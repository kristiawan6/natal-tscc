// Generated artwork (see docs/design-prompts.md). Drop files into public/art/ and rebuild:
// whatever exists is used, anything missing falls back to the built-in SVG scene.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Art = {
  hero?: { mobile: string; desktop: string };
  village?: string;
  flyer?: { src: string; width: number; height: number };
};

/** Width/height of a PNG or JPEG, read from its header. null for anything else. */
export function imageSize(b: Buffer): { width: number; height: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) }; // SOFn frame header
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  return null;
}

export function readArt(dir = join(process.cwd(), "public/art")): Art {
  const find = (name: string) => ["png", "jpg", "jpeg", "webp"].map((e) => `${name}.${e}`).find((f) => existsSync(join(dir, f)));
  const url = (f?: string) => (f ? `/art/${f}` : undefined);

  const mobile = url(find("hero-mobile"));
  const desktop = url(find("hero-desktop"));
  const flyerFile = ["png", "jpg", "jpeg"].map((e) => `flyer.${e}`).find((f) => existsSync(join(dir, f)));
  const flyerSize = flyerFile ? imageSize(readFileSync(join(dir, flyerFile))) : null;

  return {
    hero: mobile || desktop ? { mobile: (mobile ?? desktop)!, desktop: (desktop ?? mobile)! } : undefined,
    village: url(find("village")) ?? desktop, // the desktop hero works as the strip too
    flyer: flyerFile && flyerSize ? { src: `/art/${flyerFile}`, ...flyerSize } : undefined,
  };
}
