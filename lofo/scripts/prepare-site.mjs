import { cp, mkdir, rm } from "node:fs/promises";

const publishDirectory = new URL("../dist/", import.meta.url);
await rm(publishDirectory, { recursive: true, force: true });
await mkdir(publishDirectory, { recursive: true });

const staticEntries = [
  "index.html",
  "posting.html",
  "daftar-barang.html",
  "detail-barang.html",
  "tentang-kami.html",
  "css",
  "js",
  "assets",
  "uploads"
];

for (const entry of staticEntries) {
  await cp(
    new URL(`../${entry}`, import.meta.url),
    new URL(entry, publishDirectory),
    { recursive: true, force: true }
  );
}
