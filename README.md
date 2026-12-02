# Who.ai — AI 가치관 밸런스 게임

> 팀 乘終船 (김선욱, 전종환, 하승호) · 인공지능입문 하네스 엔지니어링 팀 과제 (2026.10)
>
> 🔗 원본 저장소: [haseungho0411/Who.ai](https://github.com/haseungho0411/Who.ai) · 배포: 수업 기간 Render에 배포해 시연했고, 현재는 중단된 상태입니다.

## 화면

| 테마 선택 | A vs B 질문 | 결과 요약 |
|---|---|---|
| ![테마 선택](docs/screenshots/01_theme_select.png) | ![질문](docs/screenshots/02_question.png) | ![결과](docs/screenshots/03_result.png) |

<sub>API 키 없이 실행한 "예시 질문 모드" 화면입니다. 키를 넣으면 같은 화면에서 AI가 매 라운드 질문을 새로 만들고(기본 10라운드), 결과도 AI가 요약합니다.</sub>

## 이 저장소에 대해

팀 과제 결과물을 포트폴리오용으로 보관한 저장소입니다. 코드는 원본 저장소와 같습니다.

- **하네스 엔지니어링**: 사람이 코드를 직접 짜는 대신, Claude Code 위에 에이전트 팀(architect · frontend-dev · backend-dev · devops-engineer · qa-engineer)과 스킬을 구성한 **하네스**(`.claude/`)에 기획안을 입력해 설계 → 구현 → 테스트 → 배포 산출물을 만들게 하는 방식입니다. 이 과제에서는 "하네스 100"의 16번 풀스택 웹앱 하네스를 사용했습니다.
- **역할 분담**
  - 하승호 (팀장): 하네스 실행과 구현, 보고서 작성, Render 배포
  - **김선욱**: 서비스 방향 제안, 서비스명 "Who.ai" 제안, 일정 정리, 기획안 검토, Render 배포 방식 제안, 대면 마무리 회의 주도, 발표자료 제작
  - 전종환: 초기 기획안 작성, 발표자료 제작
- **내가 낸 방향**: 초기 기획은 한 선택지가 계속 이기면 핸디캡이 붙는 "연승형" 밸런스 게임이었습니다. 저는 매 라운드 새로운 두 선택지를 고르면서 **자신의 가치관과 취향을 알아가는 게임**으로 바꾸자고 제안했고(MBTI처럼 자기 성향을 가시화하는 데 관심이 많다는 점에 착안), 이 방향으로 최종 기획안이 만들어졌습니다.
- **배포 제안**: 처음에는 팀장 노트북에서 cloudflared 터널로 띄워서 노트북이 꺼지면 접속할 수 없었습니다. 구조를 거의 바꾸지 않고 서버 하나가 화면과 `/api`를 함께 제공하는 Render 무료 요금제 배포를 제안했고, 이 방식으로 배포했습니다.

| 지표 | 값 |
|---|---|
| 하네스가 만든 설계 문서 | 7개 (`_workspace/00~06`) |
| 테스트 | 41개 통과 (프론트 23 · 백엔드 18) |
| QA 리뷰 | 필수 수정 0건 · 권장 6건 |

---

Who.ai는 사용자가 **주거 · 일과 직업 · 인간관계 · 여가 · 소비** 다섯 테마 중 하나를 고르면, AI(Claude)가 지금까지의 선택을 보고 매번 새로운 **A vs B 질문**을 만들어 주는 가치관 밸런스 게임입니다. 한 질문은 한 가지 가치 축만 가르도록 설계되어 있고, 섞인 선택이 나오면 다음 질문에서 그 요소를 갈라 봅니다. 10라운드가 끝나거나 "결과 보기"를 누르면 AI가 선택 경향을 3~4문장으로 요약합니다. 데이터베이스·회원가입·기록 저장은 없으며, **자신을 돌아보는 게임이지 검증된 성격 검사가 아닙니다.**

## 구성

| 위치 | 내용 | 포트 |
|------|------|------|
| `src/frontend` | Vite + React + TypeScript SPA | 5173 (dev) |
| `src/backend` | Node.js + Express + TypeScript, `@anthropic-ai/sdk` | 8787 |

개발 중에는 브라우저가 Vite(5173)에만 접속하고 `/api` 요청은 Vite proxy가 백엔드(8787)로 넘깁니다. API 키는 **백엔드 환경변수에만** 존재합니다.

## 빠른 시작

요구 사항: Node.js 20 이상 (22 LTS 권장)

```bash
# 1. 의존성 설치 (루트에서 한 번 — 프론트/백엔드 워크스페이스 모두 설치)
npm install

# 2. 백엔드 환경변수 파일 만들기
cp src/backend/.env.example src/backend/.env
#    src/backend/.env 를 열어 ANTHROPIC_API_KEY=sk-ant-... 입력 (선택)

# 3. 프론트 + 백엔드 동시 실행
npm run dev
```

브라우저에서 **http://localhost:5173** 을 엽니다.

| 스크립트 | 설명 |
|----------|------|
| `npm run dev` | 백엔드(`tsx watch`)와 프론트(Vite)를 `concurrently`로 동시 실행 |
| `npm run build` | 프론트 `vite build` → `src/frontend/dist`, 백엔드 `tsc` → `src/backend/dist` |
| `npm test` | 각 워크스페이스의 테스트 실행 (API 키 불필요) |
| `npm start` | 프로덕션 실행: 백엔드가 `/api`와 빌드된 프론트를 함께 서빙 (http://localhost:8787) |

## 키 없이 시연하기 (1단계 예시 모드)

API 키가 없어도 앱은 그대로 동작합니다.

1. `src/backend/.env`에서 `ANTHROPIC_API_KEY`를 비워 두거나 `.env` 파일 자체를 만들지 않습니다.
2. `npm run dev` 후 http://localhost:5173 접속.
3. 화면 상단에 **"예시 질문 모드"** 배지가 보이면 1단계 모드입니다. 테마별 내장 예시 질문 3개로 진행되고, 결과 화면에는 로컬에서 만든 요약이 표시됩니다.

백엔드를 아예 띄우지 않고 프론트만 실행해도(`npm run dev --workspace src/frontend`) `/api/health`가 실패하므로 자동으로 예시 모드가 됩니다.

키를 넣고 백엔드를 다시 시작하면 2단계(AI 실시간 질문)·3단계(AI 결과 요약)가 활성화됩니다. 확인: `curl http://localhost:8787/api/health` → `{"ok":true,"aiEnabled":true}`

## Docker로 실행

```bash
docker build -t who-ai .
docker run --rm -p 8787:8787 --env-file src/backend/.env who-ai   # 키 없이 시연하려면 --env-file 생략
```

http://localhost:8787 접속. 자세한 내용과 클라우드 배포는 [`_workspace/05_deploy_guide.md`](_workspace/05_deploy_guide.md) 참고.

## 기획안 확인 기준 체크리스트

기획안 7장의 1~3단계 확인 기준은 다음 문서에 정리되어 있습니다.

- [기획안 확인 기준 (00_input.md)](_workspace/00_input.md#확인-기준-기획안-7장--qa-체크리스트로-사용)
- [테스트 계획 / 체크리스트 (04_test_plan.md)](_workspace/04_test_plan.md)

## 문서

- [아키텍처](_workspace/01_architecture.md) · [API 명세](_workspace/02_api_spec.md) · [상태 모델](_workspace/03_db_schema.md) · [배포 가이드](_workspace/05_deploy_guide.md)

## 보안 메모

- `.env`는 `.gitignore`에 포함되어 있습니다. **API 키를 커밋하거나 채팅·스크린샷에 올리지 마세요.**
- 키가 노출되었다면 즉시 Anthropic Console에서 해당 키를 폐기(revoke)하고 새로 발급하세요.
