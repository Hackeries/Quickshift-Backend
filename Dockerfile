# ---- Base -------------------------------------------------------------------
FROM node:22-alpine AS base
WORKDIR /usr/src/app
# tini for correct signal handling / graceful shutdown
RUN apk add --no-cache tini
COPY package*.json ./

# ---- Development (used by docker-compose; hot reload) ------------------------
FROM base AS development
RUN npm ci
COPY . .
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["npm", "run", "start:dev"]

# ---- Build ------------------------------------------------------------------
FROM base AS build
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

# ---- Production -------------------------------------------------------------
FROM node:22-alpine AS production
WORKDIR /usr/src/app
RUN apk add --no-cache tini
ENV NODE_ENV=production
COPY --from=build /usr/src/app/node_modules ./node_modules
COPY --from=build /usr/src/app/dist ./dist
COPY --from=build /usr/src/app/package*.json ./
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
