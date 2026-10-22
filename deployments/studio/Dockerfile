FROM node:26.12.0-alpine3.24@sha256:6f08a523443ddedf52941874c203475b0ad503e859ad70cb26ab8be9a517dbd5 AS build

WORKDIR /app/apps/studio
COPY packages/contracts/ /app/packages/contracts/
COPY apps/studio/package.json apps/studio/package-lock.json ./
RUN npm ci
COPY apps/studio/ ./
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
