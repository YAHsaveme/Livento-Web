FROM node:26.13.0-alpine3.24@sha256:c6ad9e9c1d80f6eb607c26b4b0a132ff7a2344fad1c78ea3baa2a7d4c8de6d94 AS build

WORKDIR /app/apps/studio
COPY packages/contracts/ /app/packages/contracts/
COPY apps/studio/package.json apps/studio/package-lock.json ./
RUN npm ci
COPY apps/studio/ ./
# Analytics stays off unless the build passes "enabled" / "true" (compose build.args).
# .dockerignore drops .env*, so these build args are the only way to turn them on.
ARG VITE_LIVENTO_WEB_ANALYTICS=
ARG VITE_LIVENTO_PRODUCT_USAGE_ENABLED=
ARG VITE_ORDER_TRACKING_ENABLED=
ARG VITE_BYOK_AVATAR_ENABLED=
ARG VITE_PRODUCT_INTAKE_ENABLED=
ENV VITE_LIVENTO_WEB_ANALYTICS=${VITE_LIVENTO_WEB_ANALYTICS}
ENV VITE_LIVENTO_PRODUCT_USAGE_ENABLED=${VITE_LIVENTO_PRODUCT_USAGE_ENABLED}
ENV VITE_ORDER_TRACKING_ENABLED=${VITE_ORDER_TRACKING_ENABLED}
ENV VITE_BYOK_AVATAR_ENABLED=${VITE_BYOK_AVATAR_ENABLED}
ENV VITE_PRODUCT_INTAKE_ENABLED=${VITE_PRODUCT_INTAKE_ENABLED}
RUN npm run build

FROM nginx:1.30.5-alpine3.24@sha256:0985e772fb9f729e6fa0980da05fca5d9c468e870eed43071545afa9d2e27d94

RUN rm /etc/nginx/conf.d/default.conf

COPY deployments/studio/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/studio/dist/ /usr/share/nginx/html/

RUN sed -i \
      -e '/^user /d' \
      -e 's#^pid[[:space:]].*;#pid /tmp/nginx.pid;#' \
      /etc/nginx/nginx.conf \
    && chown -R nginx:nginx /var/cache/nginx /var/log/nginx /usr/share/nginx/html

EXPOSE 8080

USER nginx

CMD ["nginx", "-g", "daemon off;"]
