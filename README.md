# Livento Web

<img src="apps/studio/public/pwa/icon-192.png" width="72" height="72" alt="Livento logo" />

Livento is designed for retailers of all sizes and businesses across Vietnam, from independent shops to established enterprises. It provides a browser-based workspace for preparing and running AI-hosted sales livestreams. This repository contains the public site, the merchant Studio, and the restricted interfaces used by platform operators. The merchant experience starts with Facebook Live. Publishing and comment collection depend on the connected Page, its permissions, and the services configured for that environment.

[Visit Livento](https://studio.livento.id.vn/) · [Open Studio](https://studio.livento.id.vn/studio) · [Help Center](https://studio.livento.id.vn/tro-giup)

## Product showcase

See how Livento helps retail teams prepare and run AI-hosted sales livestreams.

[<img src="apps/site/public/assets/livento/film/livento-demo-saas-poster.webp" width="640" alt="Watch the Livento product overview video" />](apps/site/public/assets/livento/film/livento-demo-saas-homepage.mp4)

[Watch the Livento product overview video](apps/site/public/assets/livento/film/livento-demo-saas-homepage.mp4)

### Live demonstrations

We host product demonstration livestreams on our official Facebook page, showcasing how Livento's AI host presents products in a live commerce setting.

[Watch our Facebook demonstration](https://www.facebook.com/share/v/1Dy53yKsxx/) · [Follow Livento on Facebook](https://www.facebook.com/profile.php?id=61576966209850)

## From catalog to broadcast

- **Prepare the session.** Choose products from the workspace catalog, edit the sales script, and select an avatar and voice for the AI host.
- **Set the stage.** Arrange the host, product visuals, and background in the scene editor. Preview the audio and layout and review the destination's readiness before starting the broadcast.
- **Run the live session.** Start and stop the broadcast, follow its status, and manage incoming comments and moderation from the live room. Session history and reports help the merchant review what happened afterward.

## Frontend architecture

| Location                                   | Responsibility                                                                                                                                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`apps/site`](apps/site)                   | Next.js App Router application for marketing, help, account entry, and a project launcher that hands off to Studio.                                                                                                |
| [`apps/studio`](apps/studio)               | React, TypeScript, and Vite application for session authoring, the live room, and operator screens. Studio can be installed as a PWA in supported browsers. Live media and workspace changes require a connection. |
| [`packages/contracts`](packages/contracts) | Shared `@livento/web-contract` package with route, auth, analytics, and Studio types, plus brand styles and Sass design tokens used by both apps.                                                                  |
| [`deployments`](deployments)               | Separate Docker definitions for the Next.js Site and the Vite Studio.                                                                                                                                              |

Site and Studio run separately so public and account routes can move to Next.js without moving the live room at the same time. Studio organizes its API clients by domain and shares one transport for authentication and response handling. Read the [frontend architecture](docs/architecture.md) and [route migration contract](docs/architecture/frontend-strangler-contract.md) for the application and serving boundaries.

Livento API owns workspace authorization, business records, and AI Runtime requests. Studio calls the API under `/api/v1`, receives session activity through server-sent events, and joins LiveKit media rooms with session credentials issued by the backend. Provider credentials stay on the server. Media uploads use an API-issued upload ticket, a direct storage upload, and a completion call back to the API.

Platform Admin and AI Runtime Operations are separate operator surfaces within Studio. Admin exposes operational views and scoped actions, and Runtime Operations provides access to shared AI resources. The backend authorizes operator actions independently of merchant workspace membership. See [Platform Admin](docs/features/platform-admin.md) and [Runtime Operations](docs/runtime-operations-direction.md).

## Run locally

Use Node.js 24 and npm. From the repository root, install the dependencies and start Studio.

```sh
npm run setup
npm run dev
```

Open [Studio on localhost](http://localhost:5173/studio), or use the address printed by Vite if the default port is occupied. Installing and starting the frontend requires no Go or Python checkout. For authenticated workspace flows, run the companion API using its local setup. Studio proxies `/api/v1` in development. If you use a different gateway, set `VITE_LIVENTO_API_BASE_URL` to its API base URL. Vite exposes this setting to the browser.

To run Site in a separate terminal, copy [`apps/site/.env.example`](apps/site/.env.example) to `apps/site/.env.local`. Set `LIVENTO_API_ORIGIN` to the API gateway origin and `NEXT_PUBLIC_LIVENTO_VITE_ORIGIN` to the running Studio origin, typically `http://localhost:5173`. Keep both settings free of credentials.

```sh
npm run dev:site
```

Open [Site on localhost](http://localhost:4180/). The [Site release guide](docs/runbooks/site-release-https-origins.md) describes the build arguments and HTTPS origins required for the Site image. Build the Studio image from the repository root with `docker build -f deployments/studio/Dockerfile -t livento-web:local .`.

For a local preview of the AI Runtime Operations interface without provider access, run `go run ./cmd/ai-connector-service/tools/runtimeops-preview` in Livento API and `npm run dev:operations-preview` from `apps/studio`. Open [the operations preview](http://127.0.0.1:4275/van-hanh-ai). This preview uses simulated AI responses.

## Further reading

- [Product brief](PRODUCT.md), [design system](DESIGN.md), and [merchant session reporting](docs/features/merchant-session-report.md)
- [Documentation index](docs/README.md), [contributing guide](CONTRIBUTING.md), and [security policy](SECURITY.md)

## Livento repositories

| Repository                                                                  | Responsibility                                                     |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| [Livento Web](https://github.com/YAHsaveme/Livento-Web)                     | Public site, merchant Studio, and operator interfaces              |
| [Livento API](https://github.com/YAHsaveme/Livento-API)                     | Business APIs, platform integration, and session orchestration     |
| [Livento AI Runtime](https://github.com/justHman/ai-livestream-commerce-vn) | AI host execution and real-time media                              |
| [Livento Product Spec](https://github.com/nhatanh-dev/livento-product-spec) | Product decisions, operating rules, and cross-repository contracts |
