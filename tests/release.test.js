import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, spyOn } from "bun:test";
import { chrome, edge, firefox, syncPreviews } from "../scripts/release.js";
import manifest from "../extension/manifest.json";

async function simulate(keys, responses, run) {
  const previous = { ...process.env };
  const calls = [];
  const mock = spyOn(globalThis, "fetch").mockImplementation(async (url, opts) => {
    calls.push({ url, ...opts });
    if (!responses.length) throw new Error("Unexpected call");
    const data = responses.shift();
    return data instanceof Response ? data : Response.json(data);
  });
  try {
    for (const k of keys) process.env[k] = k === "CHROME_EXTENSION_ID" ? "a".repeat(32) : "test";
    await run();
    expect(responses).toHaveLength(0);
    return calls;
  } finally {
    mock.mockRestore();
    for (const k of keys)
      if (previous[k] === undefined) delete process.env[k];
      else process.env[k] = previous[k];
  }
}
const chromeKeys = ["CHROME_ACCESS_TOKEN", "CHROME_EXTENSION_ID"];
test("Chrome leaves an in-flight review alone", async () => {
  await expect(
    simulate(chromeKeys, [{ submittedItemRevisionStatus: { state: "PENDING_REVIEW" } }], chrome),
  ).rejects.toThrow("pending submission");
});
test("Chrome publishes only after successful upload", async () => {
  const calls = await simulate(
    chromeKeys,
    [{}, { uploadState: "SUCCEEDED", crxVersion: manifest.version }, { state: "PENDING_REVIEW" }],
    chrome,
  );
  expect(calls[1].url).toEndWith(":upload");
  expect(calls[2].url).toEndWith(":publish");
});
const operation = () =>
  new Response(null, { status: 202, headers: { location: "/operations/123" } });
const edgeKeys = ["EDGE_API_KEY", "EDGE_CLIENT_ID"];
test("Edge stops on failed package processing", async () => {
  await expect(simulate(edgeKeys, [operation(), { status: "Failed" }], edge)).rejects.toThrow(
    "Failed",
  );
});
test("Edge polls upload and publication and sends shared notes", async () => {
  const calls = await simulate(
    edgeKeys,
    [operation(), { status: "Succeeded" }, operation(), { status: "Succeeded" }],
    edge,
  );
  expect(calls[1].url).toEndWith("/draft/package/operations/123");
  expect(JSON.parse(calls[2].body).notes).toBe(
    (await Bun.file(`releases/${manifest.version}.json`).json()).notes,
  );
  expect(calls[3].url).toEndWith("/submissions/operations/123");
});
test("Edge reuses the latest operation with authenticated GET requests only", async () => {
  const dir = await mkdtemp(join(tmpdir(), "still-edge-"));
  const file = join(dir, "edge", "operation.json");
  const release = () => edge(false, file);
  const check = () => edge(true, file);
  try {
    await simulate(edgeKeys, [], check);
    await expect(simulate(edgeKeys, [operation(), { status: "Failed" }], release)).rejects.toThrow(
      "Failed",
    );
    const [upload] = await simulate(edgeKeys, [{ status: "Failed" }], check);
    expect(upload.method).toBe("GET");
    expect(upload.url).toEndWith("/draft/package/operations/123");

    const published = new Response(null, {
      status: 202,
      headers: { location: "/operations/abc-456?ignored=true" },
    });
    await simulate(
      edgeKeys,
      [operation(), { status: "Succeeded" }, published, { status: "Succeeded" }],
      release,
    );
    expect(await Bun.file(file).json()).toEqual({ kind: "publish", id: "abc-456" });
    const [read] = await simulate(edgeKeys, [{ status: "Succeeded" }], check);
    expect(read.method).toBe("GET");
    expect(read.headers).toEqual({ Authorization: "ApiKey test", "X-ClientID": "test" });
    expect(read.url).toEndWith("/submissions/operations/abc-456");
    for (const status of [401, 403, 404]) {
      await expect(simulate(edgeKeys, [new Response(null, { status })], check)).rejects.toThrow(
        "HTTP " + status,
      );
    }
    await Bun.write(file, JSON.stringify({ kind: "publish", id: "../other" }));
    await expect(simulate(edgeKeys, [], check)).rejects.toThrow("Invalid Edge operation");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
const gallery = [11, 12, 13, 14].map((id) => ({ id, image_size: [1280, 800] }));
const listing = { default_locale: "en-GB", guid: "still@henrydashwood.com", previews: [{ id: 5 }] };
const replacements = () => [
  ...gallery.flatMap(({ id }) => [{ id }, {}]),
  { previews: gallery },
  new Response(null, { status: 204 }),
];

test("Firefox only removes old screenshots after all replacements finish and skips unchanged artwork", async () => {
  const dir = await mkdtemp(join(tmpdir(), "still-"));
  try {
    const receipt = join(dir, "receipt.json");
    const sync = (info) => syncPreviews(info, "https://example.com/", () => ({}), receipt);
    const calls = await simulate([], replacements(), () => sync(listing));
    expect(calls.filter((c) => c.method === "POST").map((c) => c.body.get("image").name)).toEqual([
      "facebook.jpg",
      "youtube.jpg",
      "instagram.jpg",
      "x.jpg",
    ]);
    expect(JSON.parse(calls[1].body).caption["en-GB"]).toContain("Facebook");
    expect(calls.at(-2).method).toBe("GET");
    expect(calls.at(-1).url).toEndWith("/previews/5/");
    expect(calls.at(-1).method).toBe("DELETE");
    expect(await simulate([], [], () => sync({ ...listing, previews: gallery }))).toHaveLength(0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("Firefox rolls back only new previews if captioning fails", async () => {
  const deleted = [];
  const mock = spyOn(globalThis, "fetch").mockImplementation(async (url, opts) => {
    if (opts.method === "POST") return Response.json({ id: 10 });
    if (opts.method === "PATCH") return new Response(null, { status: 401 });
    deleted.push(url);
    return new Response(null, { status: 204 });
  });
  try {
    await expect(syncPreviews(listing, "https://example.com/", () => ({}))).rejects.toThrow(
      "HTTP 401",
    );
    expect(deleted).toEqual(["https://example.com/previews/10/"]);
  } finally {
    mock.mockRestore();
  }
});

test("Mozilla stops before changing the listing if Android support is missing", async () => {
  await expect(
    simulate(
      ["AMO_JWT_ISSUER", "AMO_JWT_SECRET"],
      [
        listing,
        { uuid: "abc" },
        {
          processed: true,
          valid: true,
          version: manifest.version,
          manifest_data: { explicitly_compatible_with_android: false },
        },
      ],
      firefox,
    ),
  ).rejects.toThrow("Android compatibility");
});

test("Mozilla uploads source and patches notes separately", async () => {
  const calls = await simulate(
    ["AMO_JWT_ISSUER", "AMO_JWT_SECRET"],
    [
      listing,
      { uuid: "abc" },
      {
        processed: true,
        valid: true,
        version: manifest.version,
        manifest_data: { explicitly_compatible_with_android: true },
      },
      ...replacements(),
      { id: 123, version: manifest.version },
      {},
    ],
    firefox,
  );
  expect(calls[1].body.get("channel")).toBe("listed");
  expect(calls.at(-2).body.has("source")).toBe(true);
  expect(calls.at(-2).body.get("approval_notes")).toContain("package-extension.js firefox ");
  expect(calls.at(-1).headers.Authorization).toStartWith("JWT ");
  expect(calls.at(-1).method).toBe("PATCH");
  expect(JSON.parse(calls.at(-1).body).release_notes["en-GB"]).toBeTruthy();
});

test("credential checks never upload, publish or update a store", async () => {
  const calls = [
    ...(await simulate(
      chromeKeys,
      [{ submittedItemRevisionStatus: { state: "PENDING_REVIEW" } }],
      () => chrome(true),
    )),
    ...(await simulate(edgeKeys, [], () => edge(true))),
    ...(await simulate(["AMO_JWT_ISSUER", "AMO_JWT_SECRET"], [{ id: 20417454 }], () =>
      firefox(true),
    )),
  ];
  expect(calls.map((c) => c.method)).toEqual(["GET", "GET"]);
});
