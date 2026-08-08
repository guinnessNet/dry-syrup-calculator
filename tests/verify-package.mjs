import { access } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const required = [
  "START-HERE.md",
  "BUILD-SPEC.md",
  "data/dry-syrups-v1.json",
  "tests/calculation-cases-v1.json",
];

const missing = [];
for (const relativePath of required) {
  try {
    await access(resolve(root, relativePath), constants.R_OK);
  } catch {
    missing.push(relativePath);
  }
}

if (missing.length > 0) {
  for (const relativePath of missing) {
    console.error(`FAIL: ${relativePath} 파일이 없습니다.`);
  }
  process.exit(1);
}

console.log("PASS: 패키지 필수 파일이 모두 있습니다.");
