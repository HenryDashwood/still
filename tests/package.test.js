import { expect, test } from "bun:test";
import { $ } from "bun";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import manifest from "../extension/manifest.json";

test("Safari requires a manifest description of at most 112 characters", () => {
  expect(typeof manifest.description).toBe("string");
  expect(manifest.description.trim()).not.toBe("");
  expect(manifest.description.length).toBeLessThanOrEqual(112);
});

test("Firefox ships the same extension as Chrome with only Mozilla settings added", async () => {
  const dir = await mkdtemp(join(tmpdir(), "still-"));
  try {
    await cp(join(import.meta.dir, "../extension"), join(dir, "extension"), { recursive: true });
    const script = join(import.meta.dir, "../scripts/package-extension.js");
    for (const target of ["chrome", "firefox", "firefox-desktop"]) {
      await $`${process.execPath} ${script} ${target}`.cwd(dir);
      const zip = target === "chrome" ? "dist/Still.zip" : `dist/Still-${target}.zip`;
      await $`unzip -q ${zip} -d ${target}`.cwd(dir);
      const packaged = await Bun.file(join(dir, target, "manifest.json")).json();
      if (target !== "chrome") {
        const { gecko, gecko_android } = packaged.browser_specific_settings;
        expect(gecko_android).toEqual(
          target === "firefox" ? { strict_min_version: "142.0" } : undefined,
        );
        expect(gecko.id).toBe("still@henrydashwood.com");
        expect(gecko.data_collection_permissions.required).toEqual(["none"]);
        delete packaged.browser_specific_settings;
      }
      expect(packaged).toEqual(manifest);
      for (const file of new Bun.Glob("**/*").scanSync(join(dir, "extension"))) {
        if (file === "manifest.json" || file.startsWith(".")) continue;
        expect(await Bun.file(join(dir, target, file)).bytes()).toEqual(
          await Bun.file(join(dir, "extension", file)).bytes(),
        );
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
