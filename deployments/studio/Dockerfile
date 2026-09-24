FROM node:26.9.0-alpine3.24@sha256:dbaa92e5758cbbcf85d65d5403fdb530fe3442cbe8c6dbfb7ef23365450d5070 AS build

WORKDIR /app/apps/studio
COPY packages/contracts/ /app/packages/contracts/
COPY apps/studio/package.json apps/studio/package-lock.json ./
RUN npm ci
COPY apps/studio/ ./
RUN npm run build

FROM nginx:1.30.4-alpine3.24@sha256:97d490c12ba55b4946b01546d1c3ed324e8d41ab1c9fcb2a616aa470620e5b46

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
