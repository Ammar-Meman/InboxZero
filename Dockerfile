FROM node:24-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/mobile/package.json ./apps/mobile/

RUN npm ci --workspace=apps/api --include-workspace-root --omit=dev

COPY apps/api/prisma ./apps/api/prisma
RUN npm run db:generate -w apps/api

COPY apps/api ./apps/api

ENV NODE_ENV=production
ENV PORT=4000

EXPOSE 4000

CMD ["sh", "-c", "npm run db:deploy -w apps/api && npm run start -w apps/api"]
