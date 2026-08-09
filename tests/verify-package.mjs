import { access, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { createHash } from "node:crypto";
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

const data = JSON.parse(
  await readFile(resolve(root, "data/dry-syrups-v1.json"), "utf8"),
);
const cases = JSON.parse(
  await readFile(resolve(root, "tests/calculation-cases-v1.json"), "utf8"),
);
const startHere = await readFile(resolve(root, "START-HERE.md"), "utf8");
const exampleHtml = await readFile(resolve(root, "dry-syrup-calculator.html"), "utf8");

const failures = [];
const tolerance = 1e-6;
const close = (left, right) => Math.abs(left - right) <= tolerance;
const factorFromProduct = (product) => {
  if (product.factorMethod === "direct-preparation-ratio") {
    const { powderMassG, finalVolumeMl } = product.directPreparationRatio ?? {};
    if (![powderMassG, finalVolumeMl].every((value) => Number.isFinite(value) && value > 0)) {
      return Number.NaN;
    }
    return powderMassG / finalVolumeMl;
  }
  return product.concentration.mgPerMl / (1000 * product.potency.ratio);
};
const expectedOfficialItems = new Map([
  ["kyongbo-cefpodoxime-50-5", ["201507366", "경보세프포독심프록세틸건조시럽"]],
  ["ceclor-125-5", ["200400464", "시클러건조시럽125밀리그램/5밀리리터(세파클러수화물)"]],
  ["hanmi-klary-125-5", ["200308397", "클래리건조시럽125mg/5ml(클래리트로마이신)"]],
  ["claris-250-5", ["200604204", "크래리스건조시럽250밀리그램/5밀리리터(클래리트로마이신)"]],
  ["azimax-600-15", ["200801059", "아지맥스건조시럽(아지트로마이신수화물)"]],
  ["cefosime-50-5", ["201406031", "세포심건조시럽50mg/5mL(세프포독심프록세틸)"]],
  ["seropazil-125-5", ["200400918", "세로파질건조시럽(세프프로질수화물125mg(역가)/5mL)"]],
  ["hanmiflu-6-1", ["201600829", "한미플루현탁용분말6mg/mL(오셀타미비르)"]],
  ["diflucan-350-35", ["200511062", "디푸루칸건조시럽(플루코나졸)"]],
  ["polybutine-4.8-1", ["198000169", "포리부틴드라이시럽(트리메부틴)"]],
  ["pamoxin-amoxicillin-25-1", ["197700130", "파목신시럽(아목시실린수화물)"]],
]);
if (data.schemaVersion !== 1) failures.push("schemaVersion은 1이어야 합니다.");
if (data.dataVersion !== "1.2.0") failures.push("dataVersion은 1.2.0이어야 합니다.");
if (data.formula?.activeAmountToVolumeMl !== "totalActiveAmountMg / concentrationMgPerMl") {
  failures.push("mg→mL 연쇄 산식이 없습니다.");
}
if (!/^\d{4}-\d{2}-\d{2}$/.test(data.verifiedAt ?? "")) {
  failures.push("정본 데이터 검증일 형식이 잘못됐습니다.");
}
if (data.products?.length !== 11) failures.push("기본 품목은 정확히 11개여야 합니다.");
if (new Set((data.products ?? []).map(({ id }) => id)).size !== data.products?.length) {
  failures.push("제품 ID는 서로 달라야 합니다.");
}
if (new Set((data.products ?? []).map(({ productNameKo }) => productNameKo)).size !== data.products?.length) {
  failures.push("공식 제품명은 서로 달라야 합니다.");
}

for (const product of data.products ?? []) {
  const { amountMg, volumeMl, mgPerMl } = product.concentration;
  const { activeG, productG, ratio } = product.potency;
  const calculatedConcentration = amountMg / volumeMl;
  const calculatedRatio = activeG / productG;
  const calculatedFactor = factorFromProduct(product);
  const numericValues = [amountMg, volumeMl, mgPerMl, activeG, productG, ratio, product.expectedFactorGPerMl];

  if (!numericValues.every((value) => Number.isFinite(value) && value > 0)) {
    failures.push(`${product.id}: 계산 필드는 모두 0보다 큰 유한한 숫자여야 합니다.`);
  }
  if (ratio > 1) failures.push(`${product.id}: 역가비는 1 이하여야 합니다.`);
  if (!close(calculatedConcentration, mgPerMl)) {
    failures.push(`${product.id}: 농도가 원자료와 일치하지 않습니다.`);
  }
  if (!close(calculatedRatio, ratio)) {
    failures.push(`${product.id}: 역가비가 원자료와 일치하지 않습니다.`);
  }
  if (!close(calculatedFactor, product.expectedFactorGPerMl)) {
    failures.push(`${product.id}: 환산계수가 공식과 일치하지 않습니다.`);
  }
  if (product.status !== "official-source-verified") {
    failures.push(`${product.id}: 공식 출처 검증 상태가 없습니다.`);
  }
  const expectedOfficial = expectedOfficialItems.get(product.id);
  if (!expectedOfficial) {
    failures.push(`${product.id}: 검증기에 등록되지 않은 제품입니다.`);
  } else if (
    product.source?.itemSeq !== expectedOfficial[0] ||
    product.productNameKo !== expectedOfficial[1]
  ) {
    failures.push(`${product.id}: 식약처 품목기준코드 또는 공식 제품명이 검증 목록과 다릅니다.`);
  }
  if (product.source?.status !== "official-source-verified") {
    failures.push(`${product.id}: 출처 객체의 검증 상태가 없습니다.`);
  }
  if (typeof product.source?.evidence !== "string" || product.source.evidence.trim().length < 10) {
    failures.push(`${product.id}: 공식 자료에서 옮긴 근거 문장이 없습니다.`);
  }
  if (!product.source?.url?.startsWith("https://nedrug.mfds.go.kr/")) {
    failures.push(`${product.id}: 식약처 출처 URL이 없습니다.`);
  }
  if (!/^\d+$/.test(product.source?.itemSeq ?? "")) {
    failures.push(`${product.id}: 식약처 품목기준코드가 없습니다.`);
  } else {
    if (!product.source.url.endsWith(`itemSeq=${product.source.itemSeq}`)) {
      failures.push(`${product.id}: 출처 URL과 품목기준코드가 다릅니다.`);
    }
    if (!product.source.title.includes(product.source.itemSeq)) {
      failures.push(`${product.id}: 출처 제목과 품목기준코드가 다릅니다.`);
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(product.source?.verifiedAt ?? "")) {
    failures.push(`${product.id}: 출처 검증일 형식이 잘못됐습니다.`);
  }
}

if ((cases.normalCases?.length ?? 0) < 5) {
  failures.push("정상 계산 사례가 5개 미만입니다.");
}
if ((cases.errorCases?.length ?? 0) < 4) {
  failures.push("오류 계산 사례가 4개 미만입니다.");
}

if (!exampleHtml.includes("파목신시럽(아목시실린수화물)")) {
  failures.push("예시 HTML에 파목신이 없습니다.");
}
if (!exampleHtml.includes('"powderMassG":387.5')) {
  failures.push("예시 HTML에 파목신 조제 질량이 없습니다.");
}
if (!exampleHtml.includes('"finalVolumeMl":500')) {
  failures.push("예시 HTML에 파목신 최종 부피가 없습니다.");
}
const factorFromCase = (testCase) => {
  if (testCase.factorMethod === "direct-preparation-ratio") {
    return testCase.powderMassG / testCase.finalVolumeMl;
  }
  return testCase.concentrationMgPerMl / (1000 * testCase.potencyRatio);
};
for (const testCase of cases.normalCases ?? []) {
  const factor = factorFromCase(testCase);
  const mass = testCase.prescribedVolumeMl * factor;
  if (!close(factor, testCase.expectedFactorGPerMl)) {
    failures.push(`${testCase.name}: 정상 사례 환산계수가 틀렸습니다.`);
  }
  if (!close(mass, testCase.expectedWeighingMassG)) {
    failures.push(`${testCase.name}: 정상 사례 칭량 질량이 틀렸습니다.`);
  }
}

const volumeFromActiveAmount = (totalActiveAmountMg, concentrationMgPerMl) =>
  totalActiveAmountMg / concentrationMgPerMl;
for (const testCase of cases.activeAmountCases ?? []) {
  const product = data.products.find(({ id }) => id === testCase.productId);
  if (!product) {
    failures.push(`${testCase.name}: 제품을 찾을 수 없습니다.`);
    continue;
  }
  const volume = volumeFromActiveAmount(
    testCase.totalActiveAmountMg,
    product.concentration.mgPerMl,
  );
  const factor = factorFromProduct(product);
  const mass = volume * factor;
  if (!close(volume, testCase.expectedFinalVolumeMl)) {
    failures.push(`${testCase.name}: 완전 현탁액 부피가 틀렸습니다.`);
  }
  if (!close(factor, testCase.expectedFactorGPerMl)) {
    failures.push(`${testCase.name}: 환산계수가 틀렸습니다.`);
  }
  if (!close(mass, testCase.expectedWeighingMassG)) {
    failures.push(`${testCase.name}: 칭량 질량이 틀렸습니다.`);
  }
}

const validateActiveAmountInput = (rawValue) => {
  if (rawValue === "") return "positive-finite-required";
  const value = Number(rawValue);
  if (!Number.isFinite(value)) return "invalid-number";
  if (value <= 0) return "positive-finite-required";
  return null;
};
for (const testCase of cases.activeAmountErrorCases ?? []) {
  const actualError = validateActiveAmountInput(testCase.totalActiveAmountMg);
  if (actualError !== testCase.expectedError) {
    failures.push(`${testCase.name}: 예상 오류 ${testCase.expectedError}, 실제 ${actualError}`);
  }
}

const validateInputs = ({ concentrationMgPerMl, potencyRatio, prescribedVolumeMl }) => {
  const values = [concentrationMgPerMl, potencyRatio, prescribedVolumeMl].map(Number);
  if (!values.every(Number.isFinite)) return "invalid-number";
  if (potencyRatio <= 0 || potencyRatio > 1) return "potency-out-of-range";
  if (concentrationMgPerMl <= 0 || prescribedVolumeMl <= 0) return "positive-finite-required";
  return null;
};
for (const testCase of cases.errorCases ?? []) {
  const actualError = validateInputs(testCase);
  if (actualError !== testCase.expectedError) {
    failures.push(`${testCase.name}: 예상 오류 ${testCase.expectedError}, 실제 ${actualError}`);
  }
}

const fallbackMatch = startHere.match(/```json\s*([\s\S]*?)\s*```/);
const hashMatch = startHere.match(/`DATA_SHA256`: `([a-f0-9]{64})`/);
if (!fallbackMatch) {
  failures.push("START-HERE fallback JSON을 찾을 수 없습니다.");
} else {
  try {
    const fallback = JSON.parse(fallbackMatch[1]);
    const canonical = JSON.stringify(data);
    const fallbackCanonical = JSON.stringify(fallback);
    const actualHash = createHash("sha256").update(fallbackCanonical).digest("hex");
    if (fallbackCanonical !== canonical) {
      failures.push("START-HERE fallback과 정본 JSON이 다릅니다.");
    }
    if (actualHash !== hashMatch?.[1]) {
      failures.push("START-HERE DATA_SHA256이 fallback과 다릅니다.");
    }
  } catch (error) {
    failures.push(`START-HERE fallback JSON 파싱 실패: ${error.message}`);
  }
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL: ${failure}`);
  process.exit(1);
}

console.log("PASS: 11개 제품, mL·mg 계산 사례, START-HERE fallback이 모두 일치합니다.");
