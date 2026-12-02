# syntax=docker/dockerfile:1
# Who.ai — 단일 컨테이너 이미지
#   build 스테이지: 프론트(Vite) + 백엔드(tsc) 빌드
#   runtime 스테이지: 백엔드 프로덕션 의존성 + 빌드 산출물만 포함
#   백엔드(Express, :8787)가 /api 와 프론트 정적 파일(src/frontend/dist)을 함께 서빙한다.
# API 키는 이미지에 굽지 않는다. 실행 시 `docker run -e ANTHROPIC_API_KEY=...` 로만 주입.

ARG NODE_VERSION=22

############################
# 1) build
############################
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /app

# 의존성 레이어 캐시: package.json 들만 먼저 복사
COPY package.json package-lock.json* ./
COPY src/frontend/package.json src/frontend/
COPY src/backend/package.json src/backend/
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

# 소스 복사 후 빌드 (.dockerignore 가 .env / node_modules / dist 를 제외)
COPY . .
RUN npm run build

############################
# 2) runtime
############################
FROM node:${NODE_VERSION}-alpine AS runtime
ENV NODE_ENV=production \
    PORT=8787
WORKDIR /app

# 백엔드 워크스페이스의 프로덕션 의존성만 설치
COPY package.json package-lock.json* ./
COPY src/frontend/package.json src/frontend/
COPY src/backend/package.json src/backend/
RUN if [ -f package-lock.json ]; then \
      npm ci --omit=dev --workspace src/backend --include-workspace-root=false; \
    else \
      npm install --omit=dev --workspace src/backend --include-workspace-root=false; \
    fi \
 && npm cache clean --force

# 빌드 산출물 + 런타임에 읽는 지시문 파일
COPY --from=build /app/src/backend/dist      src/backend/dist
COPY --from=build /app/src/backend/prompts   src/backend/prompts
COPY --from=build /app/src/frontend/dist     src/frontend/dist

# 루트 권한으로 실행하지 않음
RUN chown -R node:node /app
USER node

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" >/dev/null || exit 1

# 백엔드 package.json 의 "start" (= node dist/index.js) 실행
WORKDIR /app/src/backend
CMD ["npm", "run", "start"]
