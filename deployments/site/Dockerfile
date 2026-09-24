FROM node:26.9.0-alpine3.24@sha256:dbaa92e5758cbbcf85d65d5403fdb530fe3442cbe8c6dbfb7ef23365450d5070 AS build

WORKDIR /app/apps/site
ARG LIVENTO_API_ORIGIN=https://api.invalid
ARG NEXT_PUBLIC_LIVENTO_VITE_ORIGIN=https://vite-shadow.invalid
ENV LIVENTO_API_ORIGIN=${LIVENTO_API_ORIGIN}
ENV NEXT_PUBLIC_LIVENTO_VITE_ORIGIN=${NEXT_PUBLIC_LIVENTO_VITE_ORIGIN}
COPY packages/contracts/ /app/packages/contracts/
COPY apps/site/package.json apps/site/package-lock.json ./
RUN npm ci
COPY apps/studio/assets/ /app/apps/studio/assets/
COPY apps/site/ ./
RUN npm run build

FROM node:26.9.0-alpine3.24@sha256:dbaa92e5758cbbcf85d65d5403fdb530fe3442cbe8c6dbfb7ef23365450d5070 AS runtime

ENV NODE_ENV=production
ENV PORT=4180
ENV HOSTNAME=0.0.0.0
WORKDIR /app
RUN addgroup --system --gid 1001 nextjs && adduser --system --uid 1001 --ingroup nextjs nextjs
COPY --from=build --chown=nextjs:nextjs /app/apps/site/.next/standalone ./
COPY --from=build --chown=nextjs:nextjs /app/apps/site/.next/static ./apps/site/.next/static

EXPOSE 4180
USER nextjs
CMD ["node", "apps/site/server.js"]
