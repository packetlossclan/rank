FROM oven/bun:1.2-alpine AS base
WORKDIR /app

# Install dependencies first (cache layer)
COPY package.json bun.lockb* ./
RUN bun install --frozen-lockfile --production=false

# Copy source
COPY . .

CMD ["bun", "run", "src/index.ts"]
