FROM node:24.21.0-alpine3.24 AS dependencies

WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci

FROM node:24.21.0-alpine3.24 AS build

WORKDIR /app

COPY --from=dependencies /app/node_modules ./node_modules
COPY . .
# Railway passes service variables to a Docker build only when they are
# declared here. Vite reads these at build time. They live in the build stage
# only, so none of them reach the runtime image.
ARG VITE_POSTHOG_KEY
ARG VITE_APP_ENV
ARG POSTHOG_PERSONAL_API_KEY
ARG RAILWAY_GIT_COMMIT_SHA
RUN npm run build

FROM node:24.21.0-alpine3.24 AS runtime

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000

WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist
COPY --from=build /app/server.mjs /app/security-headers.mjs ./

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/').then((response) => { if (!response.ok) process.exit(1) }).catch(() => process.exit(1))"]

CMD ["npm", "run", "start"]
