# mg→mL→g 연쇄 계산 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 mL 직접 입력을 보존하면서 총 성분량(mg) 입력으로 완전 현탁액 부피(mL)와 칭량 질량(g)을 연쇄 계산하고, 조제용수는 숫자가 아닌 적량 안내로 표시하는 v1.2.0을 배포한다.

**Architecture:** 정본 저장소의 JSON·계산 사례·제작 계약을 먼저 확장하고, 같은 계약을 단일 HTML 예시와 START-HERE fallback에 동기화한다. 검증된 v1.2.0 태그를 만든 뒤 `maipharm-edu`가 그 고정 태그를 그대로 게시하게 하며, 실제 Claude 생성물은 배포 후 별도 새 대화에서 실측한다.

**Tech Stack:** 정적 HTML/CSS/JavaScript, Node.js ESM 검증 스크립트, JSON, GitHub Pages, Git 태그

---

## 파일 구조

### 정본 저장소 `/Users/maicto/Desktop/dry-syrup-calculator`

- Modify: `tests/calculation-cases-v1.json` — mL·mg 정상 사례와 오류 사례
- Modify: `tests/verify-package.mjs` — 데이터·산식·HTML·fallback 계약 검증
- Modify: `data/dry-syrups-v1.json` — v1.2.0 산식 메타데이터
- Modify: `BUILD-SPEC.md` — 두 입력 모드와 안전한 조제수 표현
- Modify: `README.md` — 사용법과 계산 모델
- Modify: `dry-syrup-calculator.html` — 예시 계산기 UI·계산·자체 시험
- Modify: `START-HERE.md` — 생성 지침과 v1.2.0 fallback
- Use: `scripts/sync-start-here.mjs` — JSON과 해시 동기화

### 배포 저장소 `/Users/maicto/Desktop/maipharm-edu`

- Create: `sources/dry-v1.2.0.md` — v1.2.0 START-HERE 고정 복사본
- Modify: `scripts/build-dry-page.mjs` — v1.2.0 소스·태그 사용
- Modify: `tests/verify-site.mjs` — 게시 버전·계약 검증
- Modify (generated): `dry/index.html` — GitHub Pages 게시물

---

### Task 1: 연쇄 계산 계약을 실패하는 테스트로 고정

**Files:**
- Modify: `tests/calculation-cases-v1.json`
- Modify: `tests/verify-package.mjs`

- [ ] **Step 1: mg 정상 사례를 테스트 데이터에 추가**

`tests/calculation-cases-v1.json`에 다음 배열을 추가한다.

```json
"activeAmountCases": [
  {
    "name": "파목신 총 성분량 750mg",
    "productId": "pamoxin-amoxicillin-25-1",
    "totalActiveAmountMg": 750,
    "expectedFinalVolumeMl": 30,
    "expectedFactorGPerMl": 0.775,
    "expectedWeighingMassG": 23.25
  }
]
```

- [ ] **Step 2: mg 입력 오류 사례를 추가**

같은 파일에 다음 배열을 추가한다.

```json
"activeAmountErrorCases": [
  { "name": "빈 총 성분량", "totalActiveAmountMg": "", "expectedError": "positive-finite-required" },
  { "name": "0 총 성분량", "totalActiveAmountMg": 0, "expectedError": "positive-finite-required" },
  { "name": "음수 총 성분량", "totalActiveAmountMg": -1, "expectedError": "positive-finite-required" },
  { "name": "문자 총 성분량", "totalActiveAmountMg": "abc", "expectedError": "invalid-number" }
]
```

- [ ] **Step 3: 검증기에 새 계약을 추가**

`tests/verify-package.mjs`에 아래 계산과 검사를 추가한다.

```js
const volumeFromActiveAmount = (totalActiveAmountMg, concentrationMgPerMl) =>
  totalActiveAmountMg / concentrationMgPerMl;

if (data.dataVersion !== "1.2.0") failures.push("dataVersion은 1.2.0이어야 합니다.");
if (data.formula?.activeAmountToVolumeMl !== "totalActiveAmountMg / concentrationMgPerMl") {
  failures.push("mg→mL 연쇄 산식이 없습니다.");
}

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
```

HTML 계약 검사도 추가한다.

```js
for (const marker of [
  "총 성분량 (mg)",
  "완전 현탁액 부피",
  "정제수 적량",
  "최종 부피",
]) {
  if (!exampleHtml.includes(marker)) failures.push(`예시 HTML에 ${marker} 표시가 없습니다.`);
}
if (/정제수\s*30\s*mL/.test(exampleHtml)) {
  failures.push("정제수 양을 30mL로 고정하면 안 됩니다.");
}
```

- [ ] **Step 4: 테스트가 올바른 이유로 실패하는지 확인**

Run:

```bash
node tests/verify-package.mjs
```

Expected: FAIL. `dataVersion은 1.2.0`, `mg→mL 연쇄 산식`, HTML 표시 항목 누락이 보고된다.

---

### Task 2: 데이터와 제작 계약을 v1.2.0으로 갱신

**Files:**
- Modify: `data/dry-syrups-v1.json`
- Modify: `BUILD-SPEC.md`
- Modify: `README.md`

- [ ] **Step 1: 데이터 버전과 산식 메타데이터 구현**

`data/dry-syrups-v1.json`의 버전을 `1.2.0`으로 바꾸고 `formula`에 다음 필드를 추가한다.

```json
"activeAmountToVolumeMl": "totalActiveAmountMg / concentrationMgPerMl"
```

제품 11개의 공식 값은 바꾸지 않는다.

- [ ] **Step 2: BUILD-SPEC 계산 계약 구현**

`BUILD-SPEC.md` 계산 계약에 다음을 추가한다.

```text
- D: 사용자가 입력한 총 성분량(mg)
- V: 완전 현탁액 부피(mL) = D / C
- M: 칭량 질량(g) = V * K
```

MUST에 다음 계약을 명시한다.

```text
- 입력 기준은 처방용량(mL) 직접 입력과 총 성분량(mg) 입력 중 하나를 선택한다.
- 총 성분량 입력에서는 V=D/C를 먼저 계산하고 V와 M을 함께 표시한다.
- 결과 가까이에 “정제수 적량을 사용해 충분히 현탁한 뒤 최종 부피를 V mL로 맞추십시오.”라는 의미를 표시한다.
- 입력 기준을 바꾸면 이전 입력값과 결과를 지운다.
```

MUST NOT에 다음 계약을 명시한다.

```text
- 1회량, 하루 횟수, 투여일수 또는 환자별 적정용량을 계산하지 않는다.
- 정제수 첨가량을 숫자로 계산하거나 최종 부피와 같은 양이라고 표시하지 않는다.
```

- [ ] **Step 3: README 계산 모델과 파목신 예시 구현**

`README.md`에 다음 흐름을 추가한다.

```text
완전 현탁액 부피 V(mL) = 총 성분량 D(mg) ÷ 농도 C(mg/mL)
칭량 질량 M(g) = V × K
```

파목신 예시는 `750mg → 30mL → 23.25g → 정제수 적량으로 최종 30mL`로 적고, 30mL가 물 첨가량이 아님을 명시한다.

- [ ] **Step 4: 테스트를 다시 실행해 남은 실패를 확인**

Run:

```bash
node tests/verify-package.mjs
```

Expected: 데이터 버전과 연쇄 산식 실패는 사라지고 HTML 표시 항목 누락만 남는다.

---

### Task 3: 단일 HTML에 두 입력 모드 구현

**Files:**
- Modify: `dry-syrup-calculator.html`
- Test: `tests/verify-package.mjs`

- [ ] **Step 1: 입력 기준 선택과 단일 수량 입력 UI 구현**

기존 처방용량 입력 앞에 다음 선택기를 추가한다.

```html
<fieldset id="inputModeGroup">
  <legend>입력 기준</legend>
  <label><input type="radio" name="inputMode" value="volume" checked> 처방용량(mL)</label>
  <label><input type="radio" name="inputMode" value="activeAmount"> 총 성분량(mg)</label>
</fieldset>
<label for="quantityInput" id="quantityLabel">처방용량 (mL)</label>
<input type="number" id="quantityInput" step="any" inputmode="decimal" placeholder="예: 30" disabled>
```

- [ ] **Step 2: 순수 계산 함수를 구현**

기존 제품별 K 계산을 재사용하고 다음 함수를 추가한다.

```js
function calculateFromVolume(product, prescribedVolumeMl) {
  var base = calculateProduct(product, prescribedVolumeMl);
  if (base.error) return base;
  return {
    finalVolumeMl: prescribedVolumeMl,
    factor: base.factor,
    mass: base.mass
  };
}

function calculateFromActiveAmount(product, totalActiveAmountMg) {
  if (!Number.isFinite(totalActiveAmountMg)) return { error: "invalid-number" };
  if (totalActiveAmountMg <= 0) return { error: "positive-finite-required" };
  var finalVolumeMl = totalActiveAmountMg / product.concentration.mgPerMl;
  return calculateFromVolume(product, finalVolumeMl);
}
```

- [ ] **Step 3: 모드 변경 시 상태 초기화를 구현**

```js
function setInputMode(mode) {
  inputMode = mode;
  quantityInput.value = "";
  quantityLabel.textContent = mode === "activeAmount"
    ? "총 성분량 (mg)"
    : "처방용량 (mL)";
  quantityInput.placeholder = mode === "activeAmount" ? "예: 750" : "예: 30";
  invalidateResults();
}
```

각 라디오 버튼의 `change` 이벤트에서 `setInputMode(event.target.value)`를 호출한다.

- [ ] **Step 4: 결과에 연쇄 계산과 조제수 안내를 구현**

mg 모드에서는 다음 값을 함께 표시한다.

```text
완전 현탁액 부피: 30.0000mL
환산계수 K: 0.7750g/mL
칭량 질량 M: 23.2500g
조제용수: 정제수 적량을 사용해 충분히 현탁한 뒤 최종 부피를 30mL로 맞추십시오.
```

mL 모드에서도 같은 조제수 문구를 표시하되 완전 현탁액 부피는 사용자가 입력한 mL다.

- [ ] **Step 5: 자체 시험에 파목신 mg 사례 추가**

```js
var pamoxinFromMg = calculateFromActiveAmount(pamoxin, 750);
if (
  pamoxinFromMg.error ||
  Math.abs(pamoxinFromMg.finalVolumeMl - 30) > tolerance ||
  Math.abs(pamoxinFromMg.factor - 0.775) > tolerance ||
  Math.abs(pamoxinFromMg.mass - 23.25) > tolerance
) {
  console.error("[selfTest FAIL] 파목신 750mg", pamoxinFromMg);
}
```

- [ ] **Step 6: 패키지 검증을 실행해 GREEN 확인**

Run:

```bash
node tests/verify-package.mjs
```

Expected: PASS. 기존 mL 사례와 새 mg 사례가 모두 통과한다.

- [ ] **Step 7: 정본 구현 커밋**

```bash
git add BUILD-SPEC.md README.md data/dry-syrups-v1.json dry-syrup-calculator.html tests/calculation-cases-v1.json tests/verify-package.mjs
git commit -m "mg mL 연쇄 계산 추가"
```

---

### Task 4: START-HERE와 fallback 동기화

**Files:**
- Modify: `START-HERE.md`
- Use: `scripts/sync-start-here.mjs`

- [ ] **Step 1: START-HERE 생성 지침을 v1.2.0 계약으로 수정**

상단 MUST 요약을 다음 의미로 교체한다.

```text
- 입력은 기본 11제품 검색/선택 뒤 처방용량(mL) 또는 총 성분량(mg) 중 하나다.
- mg 입력에서는 완전 현탁액 부피(mL), 환산계수(g/mL), 칭량 질량(g)을 표시한다.
- 물 첨가량은 숫자로 만들지 않고 정제수 적량으로 최종 부피를 맞추라고 안내한다.
```

- [ ] **Step 2: fallback JSON과 SHA-256 동기화**

Run:

```bash
node scripts/sync-start-here.mjs
```

Expected: `START-HERE.md`의 fallback JSON이 dataVersion `1.2.0`을 포함하고 `DATA_SHA256`이 새 값으로 바뀐다.

- [ ] **Step 3: 전체 패키지 검증**

Run:

```bash
node tests/verify-package.mjs
git diff --check
```

Expected: PASS와 exit 0.

- [ ] **Step 4: 동기화 커밋**

```bash
git add START-HERE.md
git commit -m "v1.2 제작 지침 동기화"
```

---

### Task 5: 로컬 브라우저 동작 검증

**Files:**
- Test: `dry-syrup-calculator.html`

- [ ] **Step 1: 로컬 HTTP 서버 실행**

Run:

```bash
python3 -m http.server 8765
```

Expected: `http://127.0.0.1:8765/dry-syrup-calculator.html`이 열린다.

- [ ] **Step 2: mL 모드 회귀 확인**

파목신을 선택하고 30mL를 입력한다.

Expected: `K 0.7750g/mL`, `M 23.2500g`, 정제수 적량·최종 30mL 안내가 보인다.

- [ ] **Step 3: mg 모드 신규 기능 확인**

입력 기준을 총 성분량으로 바꾸고 750mg을 입력한다.

Expected: 완전 현탁액 `30mL`, `K 0.7750g/mL`, `M 23.2500g`, 정제수 적량·최종 30mL 안내가 보인다.

- [ ] **Step 4: 상태·오프라인 경계 확인**

모드를 바꾸면 값과 결과가 지워지고, 페이지 재열기 후에도 입력이 남지 않으며, 브라우저 오프라인 상태에서 같은 계산이 되는지 확인한다.

Expected: 이전 결과·입력 저장 0, 계산 중 네트워크 요청 0.

---

### Task 6: v1.2.0 릴리스 고정

**Files:**
- Verify: repository state

- [ ] **Step 1: 최종 정본 검증**

Run:

```bash
node tests/verify-package.mjs
git diff --check
git status --short
```

Expected: PASS, 형식 오류 0, 작업트리 clean.

- [ ] **Step 2: 태그 생성과 원격 반영**

```bash
git tag -a v1.2.0 -m "mg mL 연쇄 계산 v1.2.0"
git push origin main
git push origin v1.2.0
```

Expected: GitHub에 `main`과 `v1.2.0` 태그가 같은 검증 커밋을 가리킨다.

---

### Task 7: edu.maipharm.com 지침을 v1.2.0으로 배포

**Files:**
- Create: `/Users/maicto/Desktop/maipharm-edu/sources/dry-v1.2.0.md`
- Modify: `/Users/maicto/Desktop/maipharm-edu/tests/verify-site.mjs`
- Modify: `/Users/maicto/Desktop/maipharm-edu/scripts/build-dry-page.mjs`
- Modify: `/Users/maicto/Desktop/maipharm-edu/dry/index.html`

- [ ] **Step 1: 사이트 검증기를 먼저 v1.2.0으로 바꿈**

검증기의 canonical과 필수 표식을 다음과 같이 변경한다.

```js
const canonical = "https://raw.githubusercontent.com/guinnessNet/dry-syrup-calculator/v1.2.0/START-HERE.md";
const required = [
  "v1.2.0",
  "11개 제품",
  "총 성분량(mg)",
  "완전 현탁액 부피",
  "정제수 적량",
  "파목신시럽(아목시실린수화물)",
  "DATA_SHA256",
];
```

- [ ] **Step 2: 사이트 테스트가 실패하는지 확인**

Run:

```bash
npm test
```

Expected: FAIL. `sources/dry-v1.2.0.md` 또는 v1.2.0 표식이 없다고 보고한다.

- [ ] **Step 3: 고정 소스와 빌더를 구현**

정본의 `START-HERE.md`를 `sources/dry-v1.2.0.md`로 복사한다. `scripts/build-dry-page.mjs`가 새 파일을 읽고 canonical·제목·메타를 모두 v1.2.0으로 출력하게 한다.

```js
const source = readFileSync(new URL("../sources/dry-v1.2.0.md", import.meta.url), "utf8");
const canonical = "https://raw.githubusercontent.com/guinnessNet/dry-syrup-calculator/v1.2.0/START-HERE.md";
```

- [ ] **Step 4: 페이지 생성과 GREEN 확인**

Run:

```bash
npm run build
npm test
git diff --check
```

Expected: `site verification passed`, exit 0.

- [ ] **Step 5: 사이트 커밋과 푸시**

```bash
git add sources/dry-v1.2.0.md scripts/build-dry-page.mjs tests/verify-site.mjs dry/index.html
git commit -m "건조시럽 안내를 v1.2.0으로 갱신"
git push origin main
```

---

### Task 8: 공개 페이지와 Claude 재실측 게이트

**Files:**
- Verify: `https://edu.maipharm.com/dry`
- User-generated evidence: 새 Claude 결과 HTML

- [ ] **Step 1: GitHub Pages 배포 검증**

Run:

```bash
curl -sSLo /dev/null -w "%{http_code} %{url_effective} %{ssl_verify_result}\n" -L https://edu.maipharm.com/dry
curl -sSL https://edu.maipharm.com/dry | rg "v1.2.0|총 성분량\(mg\)|완전 현탁액 부피|정제수 적량"
```

Expected: `200 https://edu.maipharm.com/dry/ 0`과 네 표식 모두 출력.

- [ ] **Step 2: 사용자에게 재실측 입력문 전달**

Claude Sonnet 5 medium의 새 대화에서 다음 문장만 입력한다.

```text
https://edu.maipharm.com/dry 경로로 들어가서 내용을 확인하고, 지침대로 건조시럽 환산계수 계산기를 만들어줘.
```

- [ ] **Step 3: 새 결과물을 받기 전에는 칼럼을 수정하지 않음**

새 HTML과 화면 갈무리에서 `파목신 750mg → 30mL → 23.25g → 정제수 적량으로 최종 30mL`가 실제로 관찰된 뒤에만 3부 원고와 evidence README를 갱신한다.
