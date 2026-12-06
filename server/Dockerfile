FROM node:26.14.0-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --workspace server --ignore-scripts

COPY server/ server/
RUN npm run build --workspace server


FROM node:26.14.0-alpine
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --workspace server --omit=dev --omit=optional --omit=peer --ignore-scripts && npm cache clean --force

COPY --from=build /app/server/dist server/dist

USER node
WORKDIR /app/server
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:${PORT:-3000}/health/live > /dev/null || exit 1
CMD ["node", "dist/main.js"]
