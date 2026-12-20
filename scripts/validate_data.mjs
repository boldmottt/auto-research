import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(dirname(new URL(import.meta.url).pathname), "..");
const manifestPath = join(root, "data", "manifest.json");
const errors = [];

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    errors.push(`${path}: invalid JSON — ${error.message}`);
    return null;
  }
}

function validatePhotoPaths(json, sourcePath) {
  for (const model of json?.models || []) {
    for (const photo of model.photos || []) {
      if (!photo.src) {
        errors.push(`${sourcePath}: model "${model.id}" has a photo without src`);
        continue;
      }
      if (/^https?:\/\//.test(photo.src)) continue;
      if (!existsSync(join(root, photo.src))) {
        errors.push(`${sourcePath}: missing image "${photo.src}" for model "${model.id}"`);
      }
    }
  }
}

const manifest = readJson(manifestPath);
if (!manifest) process.exit(1);

for (const brand of manifest.brands || []) {
  if (!brand.file) continue;
  const brandPath = join(root, brand.file);
  const json = readJson(brandPath);
  if (json) validatePhotoPaths(json, brand.file);
}

function walk(path) {
  if (!existsSync(path)) return;
  for (const name of readdirSync(path)) {
    const child = join(path, name);
    if (statSync(child).isDirectory()) walk(child);
  }
}

for (const brand of manifest.brands || []) {
  if (brand.files) {
    for (const file of brand.files) {
      const json = readJson(join(root, file));
      if (json) validatePhotoPaths(json, file);
    }
  }
}

walk(join(root, "data"));

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

console.log("Data validation passed.");
