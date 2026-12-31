# One image for every production process: compose.production.yaml runs it as the
# web server, the queue worker, and the WebSocket server.

FROM node:24-slim AS assets
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Public by nature: they are written into the browser's bundle, which is why
# changing one takes a new build. The Reverb secret is never among them.
ARG VITE_REVERB_APP_KEY
ARG VITE_REVERB_HOST
ARG VITE_REVERB_PORT=443
ARG VITE_REVERB_SCHEME=https
RUN test -n "$VITE_REVERB_APP_KEY" && test -n "$VITE_REVERB_HOST" && npm run build

FROM golang:1.27-alpine AS binary
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /app .

FROM alpine:3.22
RUN apk add --no-cache ca-certificates tzdata && adduser -D -H -u 10001 trakt
WORKDIR /srv/trakt
COPY --from=binary /app ./app
COPY --from=assets /src/public ./public
RUN mkdir -p storage/app/private storage/app/public storage/framework/sessions storage/logs && chown -R trakt storage
USER trakt
ENV APP_ENV=production APP_DEBUG=false SERVER_HOST=0.0.0.0 SERVER_PORT=8000
EXPOSE 8000 8080
ENTRYPOINT ["./app"]
CMD ["serve"]
