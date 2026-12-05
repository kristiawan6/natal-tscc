import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { imageSize, readArt } from "./art";

// 1x1 PNG, and a minimal JPEG header (APP0 then SOF0 with 1350x1080).
const png = Buffer.from("89504e470d0a1a0a0000000d49484452000004380000054608060000001f15c489", "hex");
const jpg = Buffer.from("ffd8ffe000104a46494600010100000100010000ffc0001108054604380301220002110103110100", "hex");

test("imageSize reads PNG and JPEG headers", () => {
  expect(imageSize(png)).toEqual({ width: 1080, height: 1350 });
  expect(imageSize(jpg)).toEqual({ width: 1080, height: 1350 });
  expect(imageSize(Buffer.from("not an image"))).toBeNull();
});

test("readArt uses what exists and falls back for the rest", () => {
  const dir = mkdtempSync(join(tmpdir(), "art-"));
  expect(readArt(dir)).toEqual({ hero: undefined, village: undefined, flyer: undefined });
  writeFileSync(join(dir, "hero-desktop.png"), png);
  writeFileSync(join(dir, "flyer.jpg"), jpg);
  expect(readArt(dir)).toEqual({
    hero: { mobile: "/art/hero-desktop.png", desktop: "/art/hero-desktop.png" },
    village: "/art/hero-desktop.png",
    flyer: { src: "/art/flyer.jpg", width: 1080, height: 1350 },
  });
});
