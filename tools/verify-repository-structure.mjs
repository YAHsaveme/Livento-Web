import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const required = [
  "README.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  ".editorconfig",
  ".prettierrc",
  "package-lock.json",
  "docs/README.md",
  "packages/contracts/package.json",
  "apps/studio/package-lock.json",
  "apps/site/package-lock.json",
  "deployments/studio/Dockerfile",
  "deployments/site/Dockerfile",
];

for (const name of required) {
  if (!existsSync(path.join(root, name))) errors.push(`Missing maintained entry point: ${name}`);
}
for (const app of ["studio", "site"]) {
  const base = path.join(root, "apps", app);
  const manifest = JSON.parse(readFileSync(path.join(base, "package.json"), "utf8"));
  const lock = JSON.parse(readFileSync(path.join(base, "package-lock.json"), "utf8"));
  const dependency = manifest.dependencies?.["@livento/web-contract"];
  if (dependency !== "file:../../packages/contracts") {
    errors.push(`${app} must consume the canonical packages/contracts workspace package`);
  }
  if (manifest.private !== true) errors.push(`${app} must remain a private application`);
  for (const field of ["dependencies", "devDependencies"]) {
    const declared = manifest[field] ?? {};
    const locked = lock.packages?.[""]?.[field] ?? {};
    if (
      Object.keys(declared).length !== Object.keys(locked).length ||
      Object.entries(declared).some(([name, version]) => locked[name] !== version)
    ) {
      errors.push(`${app} package-lock.json differs from package.json ${field}`);
    }
  }
}

const excluded = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "coverage",
  ".tmp",
  ".cache",
  ".vite",
  ".impeccable",
  "test-results",
  "playwright-report",
  "__pycache__",
]);
// Tailwind v4 needs a plain CSS entrypoint for its Vite plugin; authored Admin styling stays in SCSS.
const allowedFrontendCss = new Set([
  "apps/studio/src/features/platform-admin/platform-admin.tailwind.css",
]);
function inspect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!excluded.has(entry.name)) inspect(filename);
    } else if (
      entry.isFile() &&
      /\.(css|go|exe|tf|sql)$/.test(entry.name) &&
      !allowedFrontendCss.has(path.relative(root, filename).split(path.sep).join("/"))
    ) {
      errors.push(
        `Unexpected source/artifact in frontend: ${path.relative(root, filename)}; use SCSS or the API repository`,
      );
    }
  }
}
inspect(root);

const owners = readFileSync(path.join(root, ".github/CODEOWNERS"), "utf8");
for (const line of owners.split("\n")) {
  const scope = line.trim().split(/\s+/)[0];
  if (
    scope.startsWith("/") &&
    scope.endsWith("/") &&
    !scope.includes("*") &&
    !existsSync(path.join(root, scope.slice(1)))
  ) {
    errors.push(`CODEOWNERS points to a missing directory: ${scope}`);
  }
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exitCode = 1;
} else {
  console.log("PASS: frontend boundaries, SCSS sources, locked dependencies and ownership paths");
}
