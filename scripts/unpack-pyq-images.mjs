// Previous Year Papers images are stored as a few pack files (assets/pyq-images) instead of
// 4,000+ loose files. This writes them out to public/qimg/pyq_*.webp, where the app, the
// published site and the Android APK expect them. Fast no-op once they are in place.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export function unpackPyqImages(root = join(dirname(fileURLToPath(import.meta.url)), "..")) {
  const dir = join(root, "assets/pyq-images");
  const out = join(root, "public/qimg");
  if (!existsSync(join(dir, "index.json"))) return 0;
  const { packs, files } = JSON.parse(readFileSync(join(dir, "index.json"), "utf8"));
  mkdirSync(out, { recursive: true });
  const cache = new Map();
  let written = 0;
  for (const [name, [p, offset, length]] of Object.entries(files)) {
    const target = join(out, name);
    if (existsSync(target) && statSync(target).size === length) continue;
    if (!cache.has(p)) cache.set(p, readFileSync(join(dir, packs[p])));
    writeFileSync(target, cache.get(p).subarray(offset, offset + length));
    written++;
  }
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`pyq images written: ${unpackPyqImages()}`);
