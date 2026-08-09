import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";

const dataUrl = new URL("../data/dry-syrups-v1.json", import.meta.url);
const startUrl = new URL("../START-HERE.md", import.meta.url);
const data = JSON.parse(await readFile(dataUrl, "utf8"));
const compact = JSON.stringify(data);
const hash = createHash("sha256").update(compact).digest("hex");
let start = await readFile(startUrl, "utf8");

start = start.replace(
  /`DATA_SHA256`: `[a-f0-9]{64}`/,
  `\`DATA_SHA256\`: \`${hash}\``,
);
start = start.replace(
  /```json\s*[\s\S]*?\s*```/,
  `\`\`\`json\n${compact}\n\`\`\``,
);

await writeFile(startUrl, start);
