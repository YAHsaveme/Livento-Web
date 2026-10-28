import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "./token-contract.mjs";

export function validateTokens(source) {
  const tokens = new Map();
  function walk(node, path = "") {
    if (!node || typeof node !== "object") return;
    if ("$value" in node) {
      if (!node.$type || !node.$description) throw new Error(`Incomplete token: ${path}`);
      tokens.set(path, node);
    }
    for (const [key, value] of Object.entries(node)) {
      if (!key.startsWith("$")) walk(value, path ? `${path}.${key}` : key);
    }
  }
  walk(source);
  for (const [path, token] of tokens) {
    const mode = path.startsWith("dark.") ? "dark" : "light";
    const canonicalPath = path.replace(/^dark\./, "semantic.");
    const value = resolve(source, canonicalPath, mode);
    if (token.$type === "color" && !/^(#[\da-f]{6}|rgba\([\d.,\s]+\))$/i.test(value))
      throw new Error(`Invalid colour: ${path}`);
    if (
      ["semantic.", "component.", "dark."].some((prefix) => path.startsWith(prefix)) &&
      token.$type === "color" &&
      !/^\{[^}]+\}$/.test(token.$value)
    )
      throw new Error(`Colour must alias a primitive: ${path}`);
  }
  return tokens;
}

function cssValue(value, type) {
  if (type === "color") return value.toLowerCase();
  if (type === "fontFamily") return value.map((v) => (/\s/.test(v) ? `"${v}"` : v)).join(", ");
  if (type === "cubicBezier") return `cubic-bezier(${value.join(", ")})`;
  return String(value);
}

export function generate(source) {
  const tokens = validateTokens(source);
  const name = (path, token) =>
    token.$extensions?.["livento.css"] ??
    `--lv-${path.replace(/^(semantic|component)\./, "").replaceAll(".", "-")}`;
  const emitted = [...tokens].filter(([path]) => /^(semantic|component)\./.test(path));
  const names = new Map(emitted.map(([path, token]) => [path, name(path, token)]));
  if (new Set(names.values()).size !== names.size) throw new Error("Duplicate CSS token name");
  const declaration = (path, token, mode) => {
    const alias = typeof token.$value === "string" && token.$value.match(/^\{([^}]+)\}$/);
    const target = alias && names.get(alias[1]);
    // Keep consumer aliases live across nested theme boundaries; primitives stay internal.
    const value = target ? `var(${target})` : cssValue(resolve(source, path, mode), token.$type);
    const line = `  ${names.get(path)}: ${value};`;
    return line.length > 100 ? `  ${names.get(path)}:\n    ${value};` : line;
  };
  const light = emitted.map(([path, token]) => declaration(path, token, "light"));
  const dark = emitted
    .filter(
      ([path]) =>
        path.startsWith("semantic.") &&
        resolve(source, path, "dark") !== resolve(source, path, "light"),
    )
    .map(([path, token]) => {
      const override = path
        .slice(9)
        .split(".")
        .reduce((node, part) => node?.[part], source.dark);
      return declaration(path, override ?? token, "dark");
    });
  // Re-declare semantic references at a theme boundary (CSS variables inherit computed values).
  const aliases = emitted
    .filter(([, token]) => /^\{(?:semantic|component)\./.test(token.$value))
    .map(([path, token]) => declaration(path, token, "light"));
  return `// Generated from tokens.json. Run node packages/contracts/styles/build-tokens.mjs.\n@use "./fonts";\n\n:root,\n[data-lv-theme="light"] {\n${light.join("\n")}\n}\n\n[data-lv-theme="dark"] {\n${[...new Set([...dark, ...aliases])].join("\n")}\n}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = JSON.parse(readFileSync(new URL("tokens.json", import.meta.url), "utf8"));
  const output = generate(source);
  const target = new URL("tokens.scss", import.meta.url);
  if (process.argv.includes("--check")) {
    if (readFileSync(target, "utf8") !== output) throw new Error("Generated tokens.scss is stale");
    console.log("TOKEN_BUILD PASS: generated artifact is current");
  } else writeFileSync(target, output);
}
