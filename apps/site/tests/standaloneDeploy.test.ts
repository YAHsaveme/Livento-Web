import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const siteRoot = process.cwd();
const repoRoot = path.resolve(siteRoot, "../..");
const dockerfile = readFileSync(path.join(repoRoot, "deployments/site/Dockerfile"), "utf8");

describe("site standalone deployment contract", () => {
  it("ships public media and Next static assets with the standalone runtime", () => {
    assert.match(
      dockerfile,
      /COPY --from=build --chown=nextjs:nextjs \/app\/apps\/site\/public \.\/apps\/site\/public/,
    );
    assert.match(
      dockerfile,
      /COPY --from=build --chown=nextjs:nextjs \/app\/apps\/site\/\.next\/static \.\/apps\/site\/\.next\/static/,
    );
  });

  it("bakes website analytics in only when the build arg enables it (off by default)", () => {
    assert.match(dockerfile, /^ARG NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS=disabled$/m);
    const env = dockerfile.indexOf(
      "ENV NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS=${NEXT_PUBLIC_LIVENTO_WEB_ANALYTICS}",
    );
    assert.ok(env >= 0);
    assert.ok(env < dockerfile.indexOf("RUN npm run build"));
  });

  it("keeps the production Site entrypoint and port pinned", () => {
    assert.match(dockerfile, /ENV PORT=4180/);
    assert.match(dockerfile, /EXPOSE 4180/);
    assert.match(dockerfile, /CMD \["node", "apps\/site\/server\.js"\]/);
  });
});
