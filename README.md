# 건조시럽 환산계수·칭량 질량 계산기

약사가 건조시럽을 처방된 분량만 칭량할 때 필요한 환산계수(g/mL)와 분말 질량(g)을 계산하는 공개 패키지다. 환자별 용량이나 최대용량을 판단하지 않는다.

## 직접 만들어 쓰기 — 권장

Claude 웹 새 대화에 아래 문장 한 줄만 입력한다.

> https://raw.githubusercontent.com/guinnessNet/dry-syrup-calculator/main/START-HERE.md 경로로 들어가서 내용을 확인하고, 지침대로 건조시럽 환산계수 계산기를 만들어줘.

[START-HERE.md](./START-HERE.md)가 행동 명세, 공식 자료로 확인한 10개 기본 품목 JSON, 계산 테스트로 Claude를 안내한다. 생성되는 화면 디자인은 매번 달라질 수 있지만 산식과 기능 경계는 같다.

## 기존 완성 예시 열기

[dry-syrup-calculator.html 원시 파일](https://raw.githubusercontent.com/guinnessNet/dry-syrup-calculator/main/dry-syrup-calculator.html)을 내려받아 브라우저에서 열 수 있다. 이 파일은 초기 UI 예시이며 현재 패키지의 기능·데이터 정본은 아니다. 새 계산기는 위의 `START-HERE.md` 경로로 생성하는 것을 권장한다.

## 패키지 정본

- [BUILD-SPEC.md](./BUILD-SPEC.md): 생성될 계산기의 필수 기능과 금지 기능
- [dry-syrups-v1.json](./data/dry-syrups-v1.json): 공식 허가정보로 확인한 기본 품목 10개
- [calculation-cases-v1.json](./tests/calculation-cases-v1.json): 정상·오류 계산 사례
- [verify-package.mjs](./tests/verify-package.mjs): 산식, 데이터, fallback 동기화 검사

로컬 검증은 Node.js만 있으면 된다.

```bash
node tests/verify-package.mjs
```

## 계산 모델

```text
농도 C(mg/mL)      = 표시 함량(mg) ÷ 표시 용량(mL)
역가비 P(g/g)       = 유효성분량(g) ÷ 제품 분말량(g)
환산계수 K(g/mL)    = C ÷ (1000 × P)
칭량 질량 M(g)      = 처방 용량(mL) × K
```

중간값을 반올림하지 않고 마지막 표시 단계에서만 반올림한다.

## 데이터 출처 정책

기본 품목의 표시농도와 분말 역가는 식품의약품안전처 의약품통합정보시스템의 품목별 허가정보에서 확인했으며, 각 제품 객체에 품목기준코드 URL과 검증일을 기록했다.

[팜IT3000 건조시럽 환산계수 계산기](https://util.thepharmacy.co.kr/)는 사용자 흐름과 계산 결과의 교차검산에만 참고했다. 해당 사이트의 사용자 공유 제품 DB는 중복·오류 가능성과 재사용 권한이 명확하지 않아 복제하지 않았다.

## 안전 범위

- 교육·업무보조용이며 실제 조제 전 최신 허가사항과 제품 라벨을 다시 확인한다.
- 체중, 연령, 진단명, 적정용량, 최대용량을 입력하거나 계산하지 않는다.
- 환자 식별정보를 저장하거나 전송하지 않는다.
- 목록 밖 제품은 농도와 제품 분말 역가를 사용자가 직접 확인해 입력한다.
