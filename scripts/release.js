import { $ } from "bun";
import { createHmac, randomUUID } from "node:crypto";
import manifest from "../extension/manifest.json";

const { version } = manifest;
const { appleVersion, notes, ios } = await Bun.file(`releases/${version}.json`).json();
if (!/^\d+\.\d+(\.\d+)?$/.test(appleVersion) || !notes?.trim() || notes.length > 500)
  throw new Error("Check Apple version and release notes (1–500 characters)");
if (
  ios &&
  (!/^\d+\.\d+(\.\d+)?$/.test(ios.appleVersion) || !ios.notes?.trim() || ios.notes.length > 500)
)
  throw new Error("Check iOS version and release notes (1–500 characters)");
if (process.env.GITHUB_REF_TYPE === "tag" && process.env.GITHUB_REF_NAME !== "v" + version)
  throw new Error("Tag must match extension/manifest.json");

export async function prepare() {
  // The AMO source archive and both binaries must use the same inputs.
  const dirty = await $`git status --porcelain -- extension scripts/package-extension.js`.text();
  if (dirty.trim()) throw new Error("Commit package inputs before preparing a release");
  for (const target of ["chrome", "firefox"])
    await $`${process.execPath} scripts/package-extension.js ${target}`;
  await $`git archive --format=zip -o dist/Still-firefox-source.zip HEAD extension scripts/package-extension.js package.json bun.lock bunfig.toml README.md`;
  const summary = ios ? `${notes}\n\niOS ${ios.appleVersion}\n${ios.notes}` : notes;
  await Bun.write("dist/notes.txt", summary + "\n");
  console.log(`Still ${version} / Safari ${appleVersion}\n${summary}`);
}

function required(key) {
  if (!process.env[key]) throw new Error("Missing " + key);
  return process.env[key];
}

async function request(url, headers, body, method = body ? "POST" : "GET") {
  const response = await fetch(url, {
    method,
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`${new URL(url).pathname}: HTTP ${response.status}`);
  return response;
}

async function poll(check) {
  for (let i = 0; i < 60; i++) {
    const result = await check();
    if (result) return result;
    await Bun.sleep(5000);
  }
  throw new Error("Operation timed out. Check the store before retrying.");
}

const json = { "Content-Type": "application/json" };
export async function chrome(checkOnly = false) {
  const id = required("CHROME_EXTENSION_ID");
  if (!/^[a-p]{32}$/.test(id)) throw new Error("Invalid Chrome extension ID");
  const auth = { Authorization: "Bearer " + required("CHROME_ACCESS_TOKEN") };
  const base = "https://chromewebstore.googleapis.com/";
  const item = "v2/publishers/b8499078-cbd9-48a9-9e67-aee7fc0ab2cf/items/" + id;
  const status = async () => (await request(base + item + ":fetchStatus", auth)).json();
  const current = await status();
  if (checkOnly) {
    console.log(
      "Chrome status read succeeded",
      current.submittedItemRevisionStatus?.state ?? current.publishedItemRevisionStatus?.state,
    );
    return;
  }
  if (["PENDING_REVIEW", "STAGED"].includes(current.submittedItemRevisionStatus?.state))
    throw new Error("Chrome already has a pending submission");
  const upload = await (
    await request(
      base + "upload/" + item + ":upload",
      { ...auth, "Content-Type": "application/zip" },
      Bun.file("dist/Still.zip"),
    )
  ).json();
  let state = upload.uploadState;
  if (state === "IN_PROGRESS")
    state = await poll(async () => {
      const next = (await status()).lastAsyncUploadState;
      return next !== "IN_PROGRESS" && next;
    });
  if (state !== "SUCCEEDED" || (upload.crxVersion && upload.crxVersion !== version))
    throw new Error("Check Chrome upload: " + state);
  const published = await (
    await request(base + item + ":publish", { ...auth, ...json }, "{}")
  ).json();
  if (!["PENDING_REVIEW", "PUBLISHED", "STAGED", "PUBLISHED_TO_TESTERS"].includes(published.state))
    throw new Error("Check Chrome publish status: " + published.state);
  console.log("Chrome:", published.state);
}

export async function edge(checkOnly = false, operationFile) {
  const auth = {
    Authorization: "ApiKey " + required("EDGE_API_KEY"),
    "X-ClientID": required("EDGE_CLIENT_ID"),
  };
  const url =
    "https://api.addons.microsoftedge.microsoft.com/v1/products/d84cd8b4-ed2c-4645-8581-67f96727a630/submissions";
  const paths = new Map([
    ["upload", "/draft/package"],
    ["publish", ""],
  ]);
  function statusUrl({ kind, id }) {
    if (!paths.has(kind) || typeof id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(id))
      throw new Error("Invalid Edge operation");
    return url + paths.get(kind) + "/operations/" + id;
  }
  if (checkOnly) {
    if (!operationFile || !(await Bun.file(operationFile).exists())) {
      if (import.meta.main)
        console.warn(
          "::warning::Edge credentials present. Live authentication skipped because no saved operation is available.",
        );
      return;
    }
    const saved = await Bun.file(operationFile).json();
    const { status } = await (await request(statusUrl(saved), auth)).json();
    if (!["Succeeded", "InProgress", "Failed"].includes(status))
      throw new Error("Unexpected Edge status response");
    console.log("Edge authentication verified. Previous", saved.kind, "status:", status);
    return;
  }
  async function operation(kind, headers, body) {
    const res = await request(url + paths.get(kind), { ...auth, ...headers }, body);
    const location = res.headers.get("location");
    if (res.status !== 202 || !location) throw new Error("Expected Edge operation ID");
    const id = new URL(location, url).pathname.split("/").filter(Boolean).pop();
    const endpoint = statusUrl({ kind, id });
    // Preserve the latest accepted operation even if polling fails or times out.
    if (operationFile) await Bun.write(operationFile, JSON.stringify({ kind, id }));
    await poll(async () => {
      const { status } = await (await request(endpoint, auth)).json();
      if (status === "InProgress") return false;
      if (status !== "Succeeded") throw new Error("Edge operation: " + status);
      return true;
    });
  }
  await operation("upload", { "Content-Type": "application/zip" }, Bun.file("dist/Still.zip"));
  await operation("publish", json, JSON.stringify({ notes }));
  console.log("Edge submission accepted");
}

const screenshots = [
  ["facebook", "Facebook Reels and Friends and following only settings"],
  ["youtube", "YouTube Shorts settings"],
  ["instagram", "Instagram Reels and Following only settings"],
  ["x", "X video viewer settings"],
];

export async function syncPreviews(info, addon, auth, receipt) {
  const endpoint = addon + "previews/";
  const previous = info.previews;
  const ids = new Set(previous?.map((p) => p.id));
  if (
    !Array.isArray(previous) ||
    ids.size !== previous.length ||
    ![...ids].every((id) => Number.isSafeInteger(id) && id > 0)
  )
    throw new Error("Unexpected Firefox preview list");

  const images = await Promise.all(
    screenshots.map(async ([site, caption]) => {
      const file = Bun.file(`store/firefox/${site}.jpg`);
      const bytes = await file.arrayBuffer();
      if (!bytes.byteLength) throw new Error("Empty screenshot: " + site);
      return {
        site,
        caption,
        file: new File([bytes], site + ".jpg", { type: "image/jpeg" }),
        hash: new Bun.CryptoHasher("sha256").update(bytes).digest("hex"),
      };
    }),
  );
  const fingerprint = JSON.stringify(
    images.map(({ site, caption, hash }) => [site, caption, hash]),
  );
  if (receipt && (await Bun.file(receipt).exists())) {
    const saved = await Bun.file(receipt).json();
    if (
      saved.fingerprint === fingerprint &&
      ids.size === images.length &&
      saved.ids.every((id, i) => id === previous[i]?.id) &&
      saved.ids.length === ids.size
    ) {
      console.log("Firefox screenshots unchanged");
      return;
    }
  }

  // Keep the previous gallery until every replacement has an ID and caption.
  const created = [];
  try {
    for (const [index, { site, file, caption }] of images.entries()) {
      const data = new FormData();
      data.set("image", file, site + ".jpg");
      data.set("position", String(index + 1));
      const { id } = await (await request(endpoint, auth(), data)).json();
      if (!Number.isSafeInteger(id) || id <= 0 || ids.has(id) || created.includes(id))
        throw new Error("Unexpected Firefox screenshot ID");
      created.push(id);
      await request(
        endpoint + id + "/",
        { ...auth(), ...json },
        JSON.stringify({ caption: { [info.default_locale]: caption } }),
        "PATCH",
      );
    }
    // AMO resizes images asynchronously. Never retire the old set on a partial upload.
    await poll(async () => {
      const { previews } = await (await request(addon, auth())).json();
      return created.every((id) =>
        previews.some((p) => p.id === id && p.image_size?.[0] > 0 && p.image_size?.[1] > 0),
      );
    });
  } catch (error) {
    for (const id of created) {
      try {
        await request(endpoint + id + "/", auth(), undefined, "DELETE");
      } catch {
        console.warn("::warning::Check Firefox preview " + id + " after failed upload");
      }
    }
    throw error;
  }
  for (const id of ids) await request(endpoint + id + "/", auth(), undefined, "DELETE");
  if (receipt) await Bun.write(receipt, JSON.stringify({ fingerprint, ids: created }));
  console.log("Updated Firefox screenshots");
}

export async function firefox(checkOnly = false, receipt) {
  const base = "https://addons.mozilla.org/api/v5/addons/";
  const addon = base + "addon/still-feed-control/";
  function auth() {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const iat = Math.floor(Date.now() / 1000);
    const data =
      encode({ alg: "HS256", typ: "JWT" }) +
      "." +
      encode({ iss: required("AMO_JWT_ISSUER"), jti: randomUUID(), iat, exp: iat + 60 });
    return {
      Authorization:
        "JWT " +
        data +
        "." +
        createHmac("sha256", required("AMO_JWT_SECRET")).update(data).digest("base64url"),
    };
  }
  if (checkOnly) {
    const profile = await (
      await request("https://addons.mozilla.org/api/v5/accounts/profile/", auth())
    ).json();
    if (String(profile.id) !== "20417454") throw new Error("Unexpected Mozilla account");
    console.log("Firefox publisher profile read succeeded");
    return;
  }
  const info = await (await request(addon, auth())).json();
  if (info.guid !== "still@henrydashwood.com" || !info.default_locale)
    throw new Error("Check Mozilla listing");
  const body = new FormData();
  body.set("channel", "listed");
  body.set("upload", Bun.file("dist/Still-firefox.zip"), "Still.zip");
  const { uuid } = await (await request(base + "upload/", auth(), body)).json();
  if (!uuid) throw new Error("Missing Mozilla upload id");
  await poll(async () => {
    const result = await (await request(base + "upload/" + uuid + "/", auth())).json();
    if (!result.processed) return false;
    if (!result.valid || result.version !== version)
      throw new Error("Check Mozilla validation for " + uuid);
    if (!result.manifest_data?.explicitly_compatible_with_android)
      throw new Error("Mozilla did not confirm Firefox for Android compatibility");
    console.log("Mozilla confirmed Firefox for Android compatibility");
    return true;
  });
  await syncPreviews(info, addon, auth, receipt);
  const form = new FormData();
  form.set("upload", uuid);
  form.set("source", Bun.file("dist/Still-firefox-source.zip"), "source.zip");
  form.set(
    "approval_notes",
    "Run bun scripts/package-extension.js firefox from the source root. The JavaScript is shipped unchanged. On desktop and Android, test YouTube Shorts and a regular watch link. On Android, enable Friends and following only on Facebook and hide inline videos on Instagram and X.",
  );

  const created = await (await request(addon + "versions/", auth(), form)).json();
  if (created.version !== version) throw new Error("Verify Mozilla version before retrying");
  // Mozilla only accepts source as multipart and translated metadata as JSON.
  console.log("Mozilla version submitted", created.version);
  await request(
    addon + "versions/" + created.id + "/",
    { ...auth(), ...json },
    JSON.stringify({
      release_notes: { [info.default_locale]: notes },
    }),
    "PATCH",
  );
}

if (import.meta.main) {
  const actions = new Map(Object.entries({ prepare, chrome, edge, firefox }));
  const run = actions.get(process.argv[2]);
  if (!run) throw new Error("Expected prepare, chrome, edge or firefox");
  if (run === prepare) await prepare();
  else {
    const target = process.env.RELEASE_TARGET;
    if (!["check", "all", process.argv[2]].includes(target))
      throw new Error("Missing or mismatched release target");
    if (run === edge) await edge(target === "check", process.env.EDGE_OPERATION_FILE);
    else if (run === firefox) await firefox(target === "check", process.env.FIREFOX_ARTWORK_FILE);
    else await run(target === "check");
  }
}
