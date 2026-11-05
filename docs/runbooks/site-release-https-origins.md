# Site release: HTTPS origins

## Release contract

[`deployments/site/Dockerfile`](../../deployments/site/Dockerfile) requires both build arguments below. It exports them in the build stage and runs `npm run build:release`: [`apps/site/package.json`](../../apps/site/package.json) runs the [origin validator](../../apps/site/tools/validate-release-origins.mjs) before `next build`.

| Build argument                    | Required deployment value                                                                                                         |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `LIVENTO_API_ORIGIN`              | Real HTTPS origin of the target environment's Livento API Gateway; Site rewrites `/api/:path*` to this origin plus `/api/:path*`. |
| `NEXT_PUBLIC_LIVENTO_VITE_ORIGIN` | Real HTTPS origin of the running Studio/Vite application used by the project launcher. This value is public.                      |

Use only an origin (`https://` plus host and optional port; a trailing `/` is accepted). Do not include `/api`, another path, query, fragment, username, password, token, or any other credential. Never embed credentials in build arguments, URLs, this runbook, or verification logs.

Both values must identify actual services for the intended environment. Obtain them from the environment's maintained deployment configuration: the API Gateway and Studio HTTPS ingress/reverse-proxy host mappings and the matching variables supplied to the Site image build. Confirm those mappings with the deployment owner if unavailable; do not guess hostnames or copy another environment's values.

The existing deployment script already supplies these arguments (operator-provided context). Its environment-specific configuration is maintained outside this Web worktree; no Site deployment script or Compose service is tracked here. Check the actual invocation/configuration used for the release rather than introducing a second source of values.

## Preflight

1. Confirm the target environment and resolve both values from its deployment configuration. Verify DNS, valid TLS certificates, and that each host serves the expected service. Syntax validation alone does not check reachability, TLS, or service identity.
2. Load those two non-secret origins into the current process environment using the approved environment configuration. From the Web repository root, run the same release validator without producing assets:

   ```powershell
   node apps/site/tools/validate-release-origins.mjs
   if ($LASTEXITCODE -ne 0) { throw "Site release origin preflight failed" }
   ```

3. Confirm the deployment build passes both values as Docker **build arguments**. Setting container runtime variables alone does not replace the values used to build the image. For an authorized manual image build, after loading the real values, the equivalent invocation is:

   ```powershell
   docker build -f deployments/site/Dockerfile --build-arg "LIVENTO_API_ORIGIN=$env:LIVENTO_API_ORIGIN" --build-arg "NEXT_PUBLIC_LIVENTO_VITE_ORIGIN=$env:NEXT_PUBLIC_LIVENTO_VITE_ORIGIN" -t livento-site:release .
   ```

## Missing or invalid arguments

The release validator exits nonzero before Next builds; Docker then fails its build step. It reports the variable name without echoing the value. Missing/empty values, HTTP, malformed URLs, credentials, paths, queries, fragments, loopback addresses, and reserved placeholder hosts are rejected. Fix the originating deployment configuration, rerun preflight, and rebuild the image. Do not bypass `build:release` or substitute fake HTTPS hosts to make deployment pass.

The exact `ci-api.example.com` / `ci-vite.example.com` fixtures in [CI](../../.github/workflows/ci.yml) are permitted only with `CI=true` and `LIVENTO_CI_ORIGIN_FIXTURES=1`. They are test fixtures, never deployment destinations; do not enable that exception for a release.

## Local development and verification

[`apps/site/.env.example`](../../apps/site/.env.example) contains local HTTP origins. Use them with `npm run dev:site` from the repository root and the corresponding local API/Studio services. The [Next configuration](../../apps/site/next.config.ts) allows an HTTP API origin only outside production. Plain `npm run build` does not run the release-origin validator and is not a substitute for the Docker release gate.

Before an approved release, record staging evidence for the candidate image: commit/image identity, environment, time, expected API routing, and launcher navigation to the intended Studio HTTPS host. Follow the [frontend migration/cutover gates](../architecture/frontend-strangler-contract.md). A successful validator or image build is not staging acceptance; this runbook records no staging result.

Do not merge or deploy Draft PRs, including PR #134 while it remains Draft. Complete review and required staging gates before any separately authorized merge/deployment.
