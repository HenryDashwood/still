import { $ } from "bun";
import { copyFile, mkdir } from "node:fs/promises";
import manifest from "../extension/manifest.json";

const target = process.argv[2];
if (!["chrome", "firefox", "firefox-desktop"].includes(target))
  throw new Error("Unknown browser target");

const firefox = target !== "chrome";
const source = firefox ? `dist/${target}` : "extension";
const archive = firefox ? `../Still-${target}.zip` : "../dist/Still.zip";
const files = ["*.{js,html,css}", "icons/*.{png,svg}"].flatMap((pattern) =>
  Array.from(new Bun.Glob(pattern).scanSync("extension")),
);

await mkdir("dist", { recursive: true });
if (firefox) {
  await mkdir(source + "/icons", { recursive: true });
  for (const file of files) await copyFile("extension/" + file, source + "/" + file);
  const gecko = {
    id: "still@henrydashwood.com",
    strict_min_version: "140.0",
    data_collection_permissions: { required: ["none"] },
  };
  await Bun.write(
    source + "/manifest.json",
    JSON.stringify(
      {
        ...manifest,
        browser_specific_settings:
          target === "firefox-desktop"
            ? { gecko }
            : { gecko, gecko_android: { strict_min_version: "142.0" } },
      },
      null,
      2,
    ) + "\n",
  );
}

await $`zip -q -FS ${archive} manifest.json ${files}`.cwd(source);
