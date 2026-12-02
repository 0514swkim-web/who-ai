# 05. 배포 가이드 — Who.ai

규모: 수업 시연용 MVP. **로컬 실행이 기본**, Docker 단일 컨테이너와 단일 Node 호스팅(Render/Railway)은 선택.
DB·인증·외부 스토리지 없음 → 인프라는 "Node 프로세스 1개 + Claude API" 가 전부다.

## 0. 프론트/백엔드와의 약속 (빌드·실행 계약)

루트 스크립트와 Dockerfile은 아래 계약에 의존한다. 각 워크스페이스 `package.json`이 이를 지켜야 한다.

| 워크스페이스 | script | 기대 동작 |
|-------------|--------|----------|
| `src/frontend` | `dev` | `vite` (5173, `/api` → `http://localhost:8787` proxy) |
| `src/frontend` | `build` | `src/frontend/dist` 생성 |
| `src/frontend` | `test` (선택) | 키 없이 통과 |
| `src/backend` | `dev` | `tsx watch src/index.ts` (8787) |
| `src/backend` | `build` | `tsc` → `src/backend/dist` |
| `src/backend` | `start` | `node dist/index.js` — **dev 의존성(tsx 등) 없이** 실행 가능해야 함 (Docker runtime은 `--omit=dev`) |
| `src/backend` | `test` (선택) | Claude 클라이언트 mock, 키 없이 통과 |

- 백엔드는 `src/backend/.env`를 `dotenv`로 읽는다(파일이 없어도 오류 없이 기동). 운영 환경에서는 플랫폼/컨테이너 환경변수가 우선.
- 프로덕션(`NODE_ENV=production` 또는 `src/frontend/dist` 존재 시) 백엔드는 `../frontend/dist`(백엔드 패키지 루트 기준)를 정적 서빙하고, `/api/*` 외의 GET은 `index.html`로 폴백한다.
- `prompts/` 디렉토리는 런타임에 읽으므로 이미지에 포함한다(Dockerfile에서 복사).

## 1. 환경 구성

### 환경변수 (백엔드 전용 — 프론트에는 환경변수가 없다)

| 변수명 | 설명 | 예시 | 필수 |
|--------|------|------|------|
| `ANTHROPIC_API_KEY` | Claude API 키. 비우면 `aiEnabled=false` → 1단계 예시 모드 | `sk-ant-...` | 선택 (AI 모드엔 필요) |
| `CLAUDE_MODEL` | 사용할 모델 ID | `claude-opus-5-5` (기본값) | 선택 |
| `AI_EFFORT` | Claude effort 수준 (`low`/`medium`/`high`, `none`이면 생략) | `low` (기본값) | 선택 |
| `PORT` | 백엔드 포트 | `8787` (기본값) | 선택 (Render/Railway는 자동 주입) |
| `NODE_ENV` | `production`이면 프론트 정적 서빙 | `production` | Docker/호스팅에서 설정 |

### `.env` 위치

- 로컬: **`src/backend/.env`** (템플릿 `src/backend/.env.example`, 백엔드 에이전트 소유).
- 루트 `.env.example`은 두지 않는다. 키를 읽는 곳이 백엔드 하나뿐이므로 템플릿도 한 곳에만 둔다(중복 시 불일치 위험).

`src/backend/.env.example` 기대 내용:

```dotenv
# 비워 두면 1단계(예시 질문) 모드로 동작
ANTHROPIC_API_KEY=
CLAUDE_MODEL=claude-opus-5-5
PORT=8787
```

## 2. 로컬 실행

```bash
npm install                                        # 루트에서 1회 (workspaces 전체)
cp src/backend/.env.example src/backend/.env       # 키 입력 (선택)
npm run dev                                        # 백엔드 :8787 + 프론트 :5173
# → http://localhost:5173
```

프로덕션 모드로 로컬 확인:

```bash
npm run build
NODE_ENV=production npm start                      # → http://localhost:8787 (단일 포트)
```

키 없이 시연: `.env`의 `ANTHROPIC_API_KEY`를 비우고 실행 → 상단 "예시 질문 모드" 배지, 테마당 3문항 + 로컬 요약.

확인:

```bash
curl -s http://localhost:8787/api/health      # {"ok":true,"aiEnabled":false|true}
```

## 3. Docker 실행 (단일 컨테이너)

`Dockerfile`은 멀티스테이지: `build`(npm install + 프론트/백엔드 빌드) → `runtime`(node:22-alpine, 백엔드 prod 의존성 + `dist` + `prompts` + 프론트 `dist`, non-root `node` 유저, HEALTHCHECK `/api/health`).

```bash
docker build -t who-ai .

# AI 모드: 키는 실행 시에만 주입 (이미지에 굽지 않음)
docker run --rm -p 8787:8787 --env-file src/backend/.env who-ai
#   또는 -e ANTHROPIC_API_KEY="$ANTHROPIC_API_KEY" (셸 히스토리에 키 원문이 남지 않게 변수로 전달)

# 키 없이 시연 (1단계 예시 모드)
docker run --rm -p 8787:8787 who-ai
# → http://localhost:8787
```

- `.dockerignore`가 `**/.env`, `node_modules`, `dist`, `.git`, `_workspace`를 제외하므로 빌드 컨텍스트에 키가 들어가지 않는다.
- `docker history who-ai`로 레이어에 키가 없는지 확인할 수 있다(`ARG`/`ENV`로 키를 넘기지 말 것).

## 4. (선택) 단일 Node 호스팅 배포 — Render / Railway

### Render 무료 요금제 (확정 절차)
저장소 루트의 `render.yaml`에 아래 값이 모두 들어 있다. Render → New → **Blueprint**로 저장소를 고르면 그대로 적용되고, `ANTHROPIC_API_KEY` 값만 입력하면 된다. 수동으로 만들 때(New → Web Service)는 아래 표대로 입력한다.

| 항목 | 값 |
|------|----|
| Runtime | Node |
| Instance Type | Free |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Environment | `NODE_VERSION=22`, `NODE_ENV=production`, `SERVE_STATIC=true`, `TRUST_PROXY=1`, `CLAUDE_MODEL=claude-opus-5-5`, `AI_EFFORT=low`, `ANTHROPIC_API_KEY=<키, 비우면 예시 모드>` |

- `PORT`는 Render가 넣어 주며 서버가 그대로 읽는다.
- 무료 인스턴스는 15분 동안 요청이 없으면 잠들고, 다음 첫 접속은 깨어나는 데 1분 가까이 걸린다. 발표 직전에 한 번 열어 깨워 둔다.
- 로컬에서 같은 순서(`NODE_ENV=production npm ci --include=dev && npm run build` → `PORT=10123 NODE_ENV=production TRUST_PROXY=1 SERVE_STATIC=true npm start`)로 검증함: `/`, SPA 경로, `/api/health` 200, 없는 `/api/*` 404.

둘 다 GitHub 리포지토리 연결 → 자동 빌드 → HTTPS 기본 도메인 제공. 무료/저가 티어로 충분.

### 방법 A: Dockerfile 그대로 사용 (권장 — 로컬과 동일)
- **Render**: New → Web Service → 리포 선택 → Runtime: *Docker* → Health Check Path: `/api/health` → Environment에 `ANTHROPIC_API_KEY` (Secret), `CLAUDE_MODEL` 추가. `PORT`는 Render가 주입(백엔드가 `process.env.PORT`를 읽으면 됨).
- **Railway**: New Project → Deploy from GitHub → Dockerfile 자동 감지 → Variables에 `ANTHROPIC_API_KEY`, `CLAUDE_MODEL` → Settings → Networking → Generate Domain.

### 방법 B: Node 네이티브 빌드
| 항목 | 값 |
|------|----|
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Node 버전 | 22 (`engines.node >=20`) |
| 환경변수 | `NODE_ENV=production`, `ANTHROPIC_API_KEY`, `CLAUDE_MODEL`, `SERVE_STATIC=true`, `TRUST_PROXY=1` |
| Health Check | `/api/health` |

주의: 방법 B에서 `NODE_ENV=production`을 빌드 단계부터 걸면 `npm ci`가 devDependencies(vite, typescript)를 건너뛰어 빌드가 실패한다. 플랫폼에서 "런타임 전용" 변수로 두거나 Build Command를 `npm ci --include=dev && npm run build`로 쓴다.

### 업데이트 배포
1. `main`에 push → GitHub Actions CI 통과 확인.
2. Render/Railway가 자동 재빌드 → 헬스체크 통과 후 트래픽 전환(무중단).

### 롤백
- Render: Events/Deploys에서 이전 배포 선택 → *Rollback*.
- Railway: Deployments에서 이전 배포 → *Redeploy*.
- Docker 로컬: 이전 태그로 실행(`docker build -t who-ai:<git-sha> .` 식으로 태그를 남겨 둘 것).
- 키 문제라면 롤백 대신 환경변수만 비우면 즉시 예시 모드로 내려간다(재시작 필요).

## 5. CI/CD 파이프라인

`.github/workflows/ci.yml` — `main` push / PR 시:

1. **build-test**: checkout → Node 22 → install(`npm ci`, lock 없으면 `npm install`) → `npm run build` → `npm test` → 프론트 번들에 `sk-ant` 문자열 없는지 grep.
   `ANTHROPIC_API_KEY=""`로 고정 → 키 없이 통과해야 한다(QA: 백엔드 테스트는 Claude 클라이언트 mock).
2. **docker**: 이미지 빌드 → 키 없이 컨테이너 기동 → `/api/health`가 `"aiEnabled":false`, `/`가 HTML을 반환하는지 스모크 테스트.

CD는 Render/Railway의 GitHub 자동 배포에 맡긴다(별도 배포 시크릿 불필요). GitHub Secrets에 API 키를 넣을 필요 없음.

## 6. 인프라 구성도

```mermaid
flowchart LR
  subgraph Dev[로컬 개발]
    B1[브라우저] -->|:5173| V[Vite dev]
    V -->|/api proxy| E1[Express :8787]
  end
  subgraph Prod[Docker / Render / Railway]
    B2[브라우저] -->|HTTPS| E2["Express :PORT<br/>/api + 정적 dist"]
  end
  E1 -->|ANTHROPIC_API_KEY| C[Claude API]
  E2 -->|ANTHROPIC_API_KEY| C
  GH[GitHub main] -->|Actions CI| GH
  GH -->|auto deploy| Prod
```

## 7. 모니터링 (MVP 수준)

| 항목 | 도구 | 설정 |
|------|------|------|
| 헬스체크 | Docker `HEALTHCHECK` / Render·Railway Health Check | `GET /api/health` |
| 로그 | 플랫폼 로그 뷰어 / `docker logs` | 백엔드는 경로·상태·에러 코드만 기록 (history·키 로깅 금지, NFR-7) |
| 에러 트래킹 | (선택) Sentry | 시연 규모에선 생략. 도입 시 `beforeSend`에서 요청 body 제거 |
| 비용 | Anthropic Console Usage | 월 사용 한도(spend limit) 설정 권장 |

## 8. 키 보안 주의사항

- `ANTHROPIC_API_KEY`는 **백엔드 환경변수에만** 둔다. `VITE_` 접두사 변수로 만들지 말 것(Vite가 번들에 그대로 넣는다).
- `.env`는 `.gitignore`·`.dockerignore`에 포함. 커밋 전 `git status`로 `.env`가 추적되지 않는지 확인.
- Dockerfile에 `ARG`/`ENV`로 키를 넣지 않는다. `docker run -e` / `--env-file` / 플랫폼 Secret으로만 주입.
- 키를 채팅, 발표 슬라이드, 스크린샷, 이슈에 붙이지 않는다. 노출되면 즉시 Anthropic Console에서 **revoke 후 재발급**.
- 수업 시연용 키는 별도로 발급하고 spend limit을 낮게 설정한다. 시연 후 폐기.
- 공개 URL로 배포할 경우 누구나 내 키로 요청을 보낼 수 있다 → 서버 rate limit(IP당 분당 30회, NFR-5) 유지, 시연이 끝나면 서비스 중지 또는 키 제거.
- 검증: `npm run build && grep -r "sk-ant" src/frontend/dist` 결과가 비어 있어야 한다(CI에서 자동 확인).

## 9. 보안 체크리스트

- [x] HTTPS — Render/Railway 기본 도메인이 TLS 자동 적용 (로컬은 HTTP)
- [x] 시크릿 — 런타임 환경변수만, 이미지/리포/번들에 없음
- [x] CORS — 미설정(같은 출처만). 프로덕션도 백엔드가 프론트를 같은 출처로 서빙
- [x] Rate Limiting — `express-rate-limit` (백엔드)
- [x] Body 제한 — `express.json({ limit: '10kb' })` (백엔드)
- [x] 컨테이너 non-root 실행
- [ ] 보안 헤더 / CSP — 필요 시 백엔드에 `helmet` 추가 (MVP 범위 밖, 선택)
