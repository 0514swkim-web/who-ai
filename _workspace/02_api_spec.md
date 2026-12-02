# 02. API 명세 — Who.ai

## 기본 정보
- **Base URL**: `/api` (개발 시 Vite proxy → `http://localhost:8787`)
- **인증**: 없음 (로그인 기능 없음)
- **요청/응답 형식**: `application/json; charset=utf-8`
- **요청 body 최대 크기**: 10KB (초과 시 413)
- **요청 제한**: `/api/question`, `/api/summary` 합산 IP당 분당 30회 (`/api/health`는 제외)
- **CORS**: 미설정 (같은 출처로만 사용)

## 엔드포인트 목록
| Method | Path | 설명 | 요청 Body | 성공 응답 |
|--------|------|------|----------|----------|
| GET | `/api/health` | 서버 상태 + AI 사용 가능 여부 | - | `{ ok, aiEnabled }` |
| POST | `/api/question` | 다음 질문 생성 | `{ theme, history }` | `{ axis, a, b }` |
| POST | `/api/summary` | 선택 기록 요약 | `{ theme, history }` | `{ summary }` |

## 공통 타입

```ts
type ThemeId = "housing" | "work" | "relationships" | "leisure" | "consumption";

interface HistoryItem {
  axis: string;        // 가치 축, 예: "안정 대 변화"
  a: string;           // 선택지 A
  b: string;           // 선택지 B
  choice: "a" | "b";   // 사용자가 고른 쪽
}
```

## 입력 검증 규칙 (zod, 위반 시 400 `INVALID_INPUT`)
| 필드 | 규칙 |
|------|------|
| `theme` | 필수. 화이트리스트 `housing`, `work`, `relationships`, `leisure`, `consumption` 중 하나 |
| `history` | 필수 배열. `/api/question`: 길이 0~19 (10라운드 + 여유, 20 이상 거부). `/api/summary`: 길이 1~20 |
| `history[].axis` | 문자열, trim 후 1~30자 |
| `history[].a`, `history[].b` | 문자열, trim 후 1~120자 |
| `history[].choice` | `"a"` 또는 `"b"` 만 허용 |
| 알 수 없는 필드 | 무시(strip) |

AI 출력 검증(서버 내부, 위반 시 1회 재호출 후 502 `AI_BAD_RESPONSE`): `axis` 1~30자, `a`/`b` 1~120자, `a !== b`. 요약은 trim 후 1~1000자.

## 에러 형식 (모든 에러 공통)

```json
{
  "error": {
    "code": "INVALID_INPUT",
    "message": "사용자에게 보여줄 한국어 메시지"
  }
}
```

`INVALID_INPUT`일 때만 선택적으로 `details`(필드 경로 배열)를 포함할 수 있다: `"details": ["history.0.choice"]`.

## 에러 코드
| HTTP | code | 발생 조건 | message 예시 |
|------|------|----------|-------------|
| 400 | `INVALID_INPUT` | 검증 실패, JSON 파싱 실패 | 요청 형식이 올바르지 않습니다. |
| 404 | `NOT_FOUND` | 정의되지 않은 `/api/*` 경로 | 요청한 API를 찾을 수 없습니다. |
| 413 | `PAYLOAD_TOO_LARGE` | body 10KB 초과 | 요청이 너무 큽니다. |
| 429 | `RATE_LIMITED` | 서버 요청 제한 초과 또는 Claude API 429 | 요청이 많습니다. 잠시 후 다시 시도해 주세요. |
| 502 | `AI_BAD_RESPONSE` | AI 출력이 JSON/스키마 불일치 (재시도 후에도) | AI 응답을 이해하지 못했습니다. 다시 시도해 주세요. |
| 502 | `AI_UPSTREAM_ERROR` | Claude API 오류·타임아웃(20초)·네트워크 | AI 응답이 늦거나 실패했습니다. 다시 시도해 주세요. |
| 503 | `AI_DISABLED` | API 키 미설정, 또는 Claude 인증 실패 | 지금은 AI를 사용할 수 없습니다. |
| 500 | `INTERNAL_ERROR` | 그 외 예외 | 서버 오류가 발생했습니다. |

429 응답에는 `Retry-After` 헤더(초)를 포함한다.

---

## 상세 API

### [GET] /api/health
AI 키 설정 여부만 확인한다(실제 Claude 호출은 하지 않음 — 비용·지연 방지).

- **응답 (200)**:
```json
{ "ok": true, "aiEnabled": true }
```
- `aiEnabled`: `ANTHROPIC_API_KEY`가 비어있지 않으면 `true`.
- 에러: 없음 (서버가 떠 있으면 항상 200). 프론트는 네트워크 실패도 `aiEnabled=false`로 취급.

### [POST] /api/question
지금까지의 선택 기록을 바탕으로 다음 A/B 질문을 만든다. 첫 질문은 `history: []`.

- **요청**:
```json
{
  "theme": "housing",
  "history": [
    { "axis": "독립 대 관계", "a": "학교에서 같은 거리의 원룸에서 혼자 산다", "b": "학교에서 같은 거리의 투룸에서 친한 친구와 함께 산다", "choice": "a" }
  ]
}
```
- **응답 (200)**:
```json
{
  "axis": "편리 대 자연",
  "a": "같은 월세로 지하철역 바로 앞 원룸에 혼자 산다",
  "b": "같은 월세로 공원 바로 앞 원룸에 혼자 산다"
}
```
- **에러**: 400, 413, 429, 502, 503, 500

### [POST] /api/summary
선택 기록에서 드러난 경향을 3~4문장으로 요약한다(단정하지 않는 표현).

- **요청**:
```json
{
  "theme": "housing",
  "history": [
    { "axis": "독립 대 관계", "a": "...", "b": "...", "choice": "a" },
    { "axis": "편리 대 자연", "a": "...", "b": "...", "choice": "b" }
  ]
}
```
- **응답 (200)**:
```json
{
  "summary": "주거에서는 다른 사람과 함께하기보다 혼자만의 공간을 중시하는 편으로 보인다. 편리함보다 자연과 가까운 환경을 고른 경우가 많아, 일상의 여유를 중요하게 여기는 듯하다. ..."
}
```
- **에러**: 400(history 비어 있음 포함), 413, 429, 502, 503, 500

---

## 프론트 사용 규칙 요약
- `fetch`에 `AbortController` 25초 타임아웃. 타임아웃/네트워크 오류는 화면에서 `AI_UPSTREAM_ERROR`와 동일하게 처리.
- 응답이 2xx가 아니면 body의 `error.message`를 표시, 파싱 실패 시 기본 문구.
- `/api/question`에 보낼 history는 클라이언트 `GameState.history` 그대로(필드 4개만).
