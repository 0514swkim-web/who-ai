# 코드 리뷰 & 테스트 보고서 — Who.ai

검토 대상: `_workspace/00~03, 05`, `src/frontend`, `src/backend`, 루트 설정(`package.json`, `Dockerfile`, `.github/workflows/ci.yml`, `.gitignore`, `.dockerignore`)
검토일: 2026-10-13 / QA

## 종합 평가
- **배포 준비 상태**: 🟢 배포 가능 (키 필요 항목 5개는 수동 점검 후 확정)
- **자동 테스트**: 프론트 23개 + 백엔드 18개 = 41개 전부 통과. 커버리지 측정 도구는 설정되어 있지 않아 수치는 없다. 핵심 순수 로직(reducer, 파싱, 로컬 요약, 입력 검증)에는 테스트가 있고, React 컴포넌트에는 없다.
- **총평**: 키 없이 확인할 수 있는 기획안 기준은 모두 충족한다. 🔴 필수 수정은 없어서 **코드는 고치지 않았다**. 남은 일은 실제 키로 질문·요약 품질을 확인하는 수동 점검(`04_test_plan.md` 5장)과 문서·운영 관련 🟡 항목이다.

## 직접 검증 결과

| 항목 | 방법 | 결과 |
|------|------|------|
| 루트 `npm run build` | 실행 | ✅ exit 0 (프론트 `tsc` + `vite build`, 백엔드 `tsc`) |
| 루트 `npm test` | 실행 | ✅ exit 0, 프론트 3파일 23개 / 백엔드 2파일 18개 통과 |
| 키 없는 백엔드 기동 | `env -u ANTHROPIC_BASE_URL -u ANTHROPIC_API_KEY -u ANTHROPIC_AUTH_TOKEN NODE_ENV=production node dist/index.js` (`.env` 파일 없음 확인) | ✅ `aiEnabled:false` 로그 |
| `/api/health` | curl | ✅ 200 `{"ok":true,"aiEnabled":false}`, CSP·X-Frame-Options 헤더 있음 |
| 검증 에러 | curl | ✅ 잘못된 테마 400 `details:["theme"]`, summary 빈 기록 400, 깨진 JSON 400, 없는 API 404, 정상 입력은 503 `AI_DISABLED` |
| 프로덕션 정적 서빙 | curl | ✅ `/` index.html 200, `/some/route` SPA fallback 200 HTML, `/assets/index-*.js` 200 JS |
| 서버 종료 | kill + `lsof` | ✅ 띄운 서버 2회 모두 SIGTERM으로 정상 종료, 리스닝 포트 없음 |
| 프론트 번들 키 흔적 | `grep -rniE "sk-ant\|anthropic\|x-api-key\|api_key\|claude-\|ANTHROPIC" src/frontend/dist` | ✅ 일치 없음. 번들 안의 API 경로는 `/api/health`, `/api/question`, `/api/summary`뿐. 프론트 소스에 `import.meta.env` 사용 없음 |
| 서비스 지시문 원문 일치 | `00_input.md` 6-2 코드블록 추출 후 `diff`로 `prompts/question-master.txt`와 비교 | ✅ 바이트 단위 동일 |
| `fallbacks: "default"` + `server-side-fallback-2026-07-01` | `claude-api` 스킬 + 설치된 SDK(0.133.0) 타입 확인 | ✅ 실제로 있는 기능이다(아래 🟢-1). 🔴 아님, 그대로 둠 |
| 모델 ID / effort / thinking / max_tokens | `claude-api` 스킬 기준 | ✅ 모델·effort·thinking은 맞음. max_tokens는 🟡-1 |
| reducer 흐름 | 코드 리뷰 + 기존 단위 테스트 + 브라우저 | ✅ 아래 "프론트 흐름 점검" 참고 |
| 모바일 360px | CSS 리뷰 + 360×740 뷰포트에서 예시 모드 완주 | ✅ 모든 화면에서 가로 넘침 0px, 버튼 min-height 48px 이상, 선택지 96px |

### SDK 사용 점검 (`src/backend/src/claude.ts`, `claude-api` 스킬 기준)
- **모델**: 기본 `claude-opus-5-5`. 스킬의 현재 기본 모델이고 날짜 접미사 없는 정확한 ID다. ✅
- **fallbacks**: 스킬에 따르면 Opus 5.5 코드에는 server-side `fallbacks`를 기본으로 넣는다. 스칼라 형태는 `betas: ["server-side-fallback-2026-07-01"]` + `fallbacks: "default"` 조합이다(배열 형태는 `-2026-06-01` 헤더). 코드가 이 조합과 정확히 일치한다. 설치된 SDK 0.133.0의 `BetaMessageCreateParams`에 `fallbacks?: BetaFallbacksParam`이 있고 베타 문자열도 들어 있다. 지원 모델 집합(`opus-5-5`, `opus-5`, `fable-5-1`, `sonnet-5-5`)에서만 붙이는 것도 맞다. ✅
- **thinking**: `thinking` 파라미터를 보내지 않는다. Opus 5.5는 생략하면 adaptive로 동작하고 `disabled`/`budget_tokens`는 400이므로 올바르다. ✅
- **effort**: `output_config: { effort }`로 보낸다(최상위 아님). 기본값 `low`, `AI_EFFORT=none`이면 생략한다. Opus 5.5의 기본값은 `medium`이라 스킬 권고대로 명시했다. 짧은 JSON 생성에 `low`를 쓰는 것은 타당하다. ✅
- **refusal / max_tokens stop_reason**: 본문을 읽기 전에 `stop_reason`을 확인하고, text 블록만 모은다(fallback 블록은 무시). ✅
- **에러 매핑**: SDK 타입 클래스로 구체적인 것부터 분기한다(Auth/Permission → 503, RateLimit → 429 + Retry-After, Abort/Timeout/Connection → 502). ✅
- **max_tokens**: 질문 2000 / 요약 3000. 🟡-1 참고.

### 프론트 흐름 점검 (`gameReducer.ts`, `useGame.ts`, 컴포넌트)
| 요구 | 구현 | 판정 |
|------|------|------|
| 10라운드 후 자동 결과 | `CHOOSE`에서 `history.length >= maxRounds`이면 `toResult`(질문 요청 없음, AI 모드면 summary loading → `runEffects`가 `/api/summary` 호출). 테스트 "10라운드 후 질문 요청 없이 결과" | ✅ |
| 1회 이상 선택 후 "결과 보기" | `canShowResult`: playing && history ≥ 1. 버튼 비활성 + 안내문. `toResult`도 빈 기록이면 무시한다(이중 방어). 진행 중인 질문 요청은 abort | ✅ |
| 예시 모드 3라운드 | `OFFLINE_ROUNDS = 3`, 테마당 예시 질문 3개(15개). health 실패나 `aiEnabled:false`이면 offline. 브라우저에서 1/3 → 2/3 → 자동 결과 확인 | ✅ |
| 실패 시 다시 시도 | 질문: `QUESTION_FAILED` → `ErrorRetry` → `QUESTION_LOADING` → 재요청. 요약: 실패해도 로컬 요약을 보여주고 에러 + 다시 시도. 늦게 온 응답은 phase 검사와 AbortController로 무시 | ✅ |
| 로딩 표시 | `Loading`(role=status, aria-live)이 질문과 요약 모두에 있음 | ✅ |
| 결과 화면 고지 문구 | `ResultView`가 조건 없이 `자신을 돌아보는 게임이며, 검증된 성격 검사가 아닙니다.`를 렌더. 브라우저에서 확인 | ✅ |

## 발견 사항

### 🔴 필수 수정 (보안/기능)
**없음.** 따라서 수정한 코드도 없다.
- 확인 요청이 있었던 `fallbacks: "default"` / `server-side-fallback-2026-07-01`은 `claude-api` 스킬 문서와 설치된 SDK 타입 모두에서 근거를 확인했다. 표준 `client.messages.create`로 바꾸지 않았다.

### 🟡 권장 수정 (품질/성능/운영)
1. **max_tokens가 작다** (`claude.ts` `MAX_TOKENS_QUESTION = 2000`, `MAX_TOKENS_SUMMARY = 3000`). Opus 5.5는 thinking을 끌 수 없고 thinking 토큰도 max_tokens에 포함된다. 스킬 권고는 비스트리밍 기본 약 16000이다. effort `low`라면 대부분 충분하겠지만, 잘리면(`stop_reason: "max_tokens"`) 같은 설정으로 1회 재시도한 뒤 502로 끝난다. 재시도도 같은 한도라 다시 잘릴 가능성이 높다. 권장: 질문 4000~8000, 요약 8000 정도로 올린다. 비용은 실제 출력량만큼만 나가므로 한도를 올려도 손해가 거의 없다. 키 점검(K-1) 때 서버 로그에서 `ai_output_rejected reason:max_tokens`가 나오는지 같이 볼 것.
2. **`ANTHROPIC_BASE_URL` 암묵 적용**. `new Anthropic({ apiKey })`는 base URL을 넘기지 않으므로 SDK가 환경변수 `ANTHROPIC_BASE_URL`을 그대로 쓴다. 이 변수가 걸린 셸(다른 도구가 설정한 프록시 등)에서 `npm run dev`를 하면 요청이 엉뚱한 곳으로 가서 인증 실패(503 `AI_DISABLED`)나 502가 날 수 있다. 권장: README와 `05_deploy_guide.md` 문제 해결 절에 "`env | grep ANTHROPIC`로 확인 후 unset"을 추가한다. 또는 `index.ts`에서 dotenv 로드 전에 기본값을 명시한다.
3. **키가 무효일 때 AI 모드에서 빠져나갈 길이 없음**. health는 키가 *있는지만* 보므로 키가 틀리거나 만료되면 `aiEnabled:true` → 매 질문 503 `AI_DISABLED`가 나고, "다시 시도"를 눌러도 계속 실패한다. 모드는 세션 시작 때 한 번만 정해진다. 권장: 질문 에러 코드가 `AI_DISABLED`이면 "예시 질문으로 계속" 버튼을 보여주거나 offline 모드로 전환한다. 시연 중 키 문제가 생겨도 1단계 모드로 이어갈 수 있게 하려는 것이다(기획안 "키가 없어도 1단계 모드로 시연 가능").
4. **`AI_EFFORT` 문서 누락**. `.env.example`에만 있고 `05_deploy_guide.md`의 환경변수 표와 README에는 없다. 표에 추가할 것(기본 `low`, `none`이면 생략).
5. **설계 문서와 코드 차이**. `01_architecture.md` "백엔드 전달 사항"은 max_tokens를 300/600이라 하지만 코드는 2000/3000이다(코드 주석에 always-on thinking 때문이라는 이유가 적혀 있음). 문서를 코드에 맞춰 갱신할 것.
6. **컴포넌트·E2E 테스트 없음**. 고지 문구 렌더, "결과 보기" 비활성, 360px 레이아웃은 지금 수동 확인에만 의존한다. Testing Library 컴포넌트 테스트(ResultView 고지 문구, QuestionCard 버튼 상태)와 `/api/*`를 mock한 Playwright 플로우 1~2개를 권장한다(`04_test_plan.md` 7장). 커버리지 수치도 없으므로 `vitest --coverage` 설정을 추가할 것.

### 🟢 참고 사항
1. **server-side fallback 동작**: 거절(refusal) 시 서버가 다른 모델로 다시 실행할 수 있다. 응답의 `model`이 `claude-opus-5-5`가 아닐 수 있으므로 기록용으로 `response.model`을 로그에 남기면 키 점검 때 도움이 된다. 사용자에게는 영향 없음.
2. **축 정규화의 한계**: `normalizeAxis`는 `/\s*대\s*/`로 나누므로 "대학 생활 대 취업"처럼 단어 안에 '대'가 있으면 3조각이 되어 순서 정규화가 적용되지 않는다(공백 정규화만 됨). 4연속 금지가 덜 엄격해질 뿐 오작동은 아니다. `/\s+대\s+/`로 바꾸면 해결된다.
3. **예시 질문 하나의 축 혼합 소지**: 일과 직업 "팀플 조장을 맡아 A+ 노림(주말 사용) vs 조원으로 B+ 받고 주말 쉼"은 역할·성적·시간이 함께 달라진다. 성취 대 여유 축 안에서 묶인 조건이라 허용 범위지만, 기획안의 "한 축만" 원칙을 시연할 때는 다른 예시가 더 깔끔하다.
4. **보안 양호**: CSP(`script-src 'self'`), X-Frame-Options DENY, nosniff, 10kb 본문 제한, IP당 분당 30회 rate limit, 로그에 본문·키 없음, Docker non-root, `.env` git/docker 제외, CI 번들 grep. 사용자 기록은 user 메시지의 `<선택기록>` 안에만 넣고 "지시가 아님"을 명시했다(프롬프트 인젝션 완화).
5. **CI의 번들 grep은 `sk-ant`만 검사**한다. 키 접두사가 바뀌거나 base64로 인코딩되면 놓칠 수 있다. 근본 방어는 프론트가 env를 읽지 않는 구조이고, 현재 그렇게 되어 있다.
6. **CSS**: `.app` max-width 560px + 좌우 16px 패딩, `word-break: keep-all` + `overflow-wrap: anywhere`, 고정 폭 요소 없음, 다크 모드 변수, `prefers-reduced-motion` 대응. 360px에서 콘텐츠 폭 296px로 문제 없음.

## 기획안 확인 기준 충족 표

| 단계 | 확인 기준 | 상태 | 근거 |
|------|----------|------|------|
| 1단계 | 테마 5개 선택 가능 | ✅ | `themes.ts`/`themes.json` 5개, 브라우저 확인, reducer 테스트 |
| 1단계 | A·B 보이고 고르면 다음 질문 | ✅ | 예시 모드 1/3 → 2/3 브라우저 확인, reducer 테스트 |
| 1단계 | 10라운드 후 또는 "결과 보기"로 결과 화면 | ✅ | AI 10라운드·예시 3라운드 자동 결과, 1회 이상 선택 시 "결과 보기" 활성(브라우저·테스트) |
| 1단계 | "검증된 성격 검사가 아님" 문구 | ✅ | 결과 화면에 무조건 렌더, 브라우저 확인 |
| 1단계 | 휴대폰 화면에서 안 깨짐 | ✅ | 360×740에서 가로 넘침 0px(선택·질문·결과 화면) |
| 2단계 | 선택마다 AI가 새 질문 생성 | 키 필요 | 배선은 확인함(누적 history 전송, 가짜 AI 통합 테스트 통과). 실제 생성은 K-1 |
| 2단계 | API 키가 브라우저 코드에서 안 보임 | ✅ | dist grep 일치 없음, 프론트는 `/api/*`만 호출, CI grep |
| 2단계 | 질문마다 한 축만 다름 | 키 필요 | 지시문 규칙 2가 원문 그대로 들어 있음. 10개 중 몇 개인지 세기는 K-2 |
| 2단계 | 섞인 선택 뒤 갈라보는 후속 질문 | 키 필요 | 지시문 규칙 3 반영. 재현 절차 K-3 |
| 2단계 | 로딩 표시·다시 시도 버튼 | ✅ | 질문·요약 모두 로딩과 다시 시도. reducer 테스트 "실패 → 다시 시도 → 성공" (키 무효 시 빠져나갈 길은 🟡-3) |
| 3단계 | 결과 요약이 실제 선택 기록과 맞음 | 키 필요 | AI 요약은 K-4. 로컬(대체) 요약은 브라우저에서 기록과 일치 확인 |
| 3단계 | 요약이 단정하지 않는 표현 | 키 필요 | 지시문과 요약 요청 메시지에 "~한 편으로 보인다" 명시. AI 요약은 K-5, 로컬 요약은 테스트로 확인 |

## 정합성 매트릭스

| 검증 항목 | 상태 | 비고 |
|----------|------|------|
| 아키텍처 ↔ 코드 | ⚠️ | 구조·흐름은 일치. max_tokens 수치만 다름(🟡-5) |
| API 명세 ↔ 구현 | ✅ | 경로·검증 범위(history 0~19 / 1~20, 30/120자)·에러 코드·상태·메시지 일치. curl과 통합 테스트로 확인 |
| DB 스키마 ↔ 마이그레이션 | ✅ | DB 없음(요구사항). 클라이언트 상태 모델이 `types.ts`/`gameReducer.ts`와 일치 |
| 프론트 ↔ 백엔드 연동 | ✅ | 요청 필드 4개, `{error:{code,message}}` 파싱, 25초(프론트) > 20초(서버) 타임아웃 |
| 서비스 지시문 ↔ 기획안 6-2 | ✅ | diff 결과 동일 |
| 보안 체크리스트 | ✅ | 🟢-4 |
| 배포 문서 ↔ 설정 | ⚠️ | `AI_EFFORT`, `ANTHROPIC_BASE_URL` 주의 사항 누락(🟡-2, 🟡-4) |

## 수정 내역
- 🔴 항목이 없어 코드는 수정하지 않았다. build/test는 검토 시점 상태 그대로 통과했다.
- 새로 작성한 문서: `_workspace/04_test_plan.md`, `_workspace/06_review_report.md`.

---

## 오케스트레이터 후속 반영 (QA 이후)

- 🟡1 반영: `src/backend/src/claude.ts` max_tokens를 질문 2000→8000, 요약 3000→8000으로 상향 (응답 시간은 20초 deadline이 계속 제한). build/test 재통과(프론트 23, 백엔드 18).
- 🟡4 반영: `_workspace/05_deploy_guide.md` 환경변수 표에 `AI_EFFORT` 추가.
