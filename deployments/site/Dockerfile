FROM node:26.15.0-alpine3.24@sha256:5ad993aa6dbdfde1ee44f2e9d3cfba127e9985815965d4269b7ade77b54a8392 AS build

WORKDIR /app/apps/site
ARG LIVENTO_API_ORIGIN
ARG NEXT_PUBLIC_LIVENTO_VITE_ORIGIN
ENV LIVENTO_API_ORIGIN=${LIVENTO_API_ORIGIN}
ENV NEXT_PUBLIC_LIVENTO_VITE_ORIGIN=${NEXT_PUBLIC_LIVENTO_VITE_ORIGIN}
# Website analytics stays off unless the build passes "enabled" (compose build.args).
ARG NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS=disabled
ENV NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS=${NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS}
COPY packages/contracts/ /app/packages/contracts/
COPY apps/site/package.json apps/site/package-lock.json ./
RUN npm ci
COPY apps/studio/assets/ /app/apps/studio/assets/
COPY apps/site/ ./
RUN npm run build:release

FROM node:26.15.0-alpine3.24@sha256:5ad993aa6dbdfde1ee44f2e9d3cfba127e9985815965d4269b7ade77b54a8392 AS runtime

ENV NODE_ENV=production
ENV PORT=4180
ENV HOSTNAME=0.0.0.0
WORKDIR /app
RUN addgroup --system --gid 1001 nextjs && adduser --system --uid 1001 --ingroup nextjs nextjs
COPY --from=build --chown=nextjs:nextjs /app/apps/site/.next/standalone ./
COPY --from=build --chown=nextjs:nextjs /app/apps/site/public ./apps/site/public
COPY --from=build --chown=nextjs:nextjs /app/apps/site/.next/static ./apps/site/.next/static

EXPOSE 4180
USER nextjs
CMD ["node", "apps/site/server.js"]
