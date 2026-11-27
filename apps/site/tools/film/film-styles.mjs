import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compile } from "sass";

export function compileFilmStyles() {
  const source = fileURLToPath(new URL("./film.scss", import.meta.url));
  const css = compile(source).css;
  mkdirSync(new URL("./.cache/", import.meta.url), { recursive: true });
  writeFileSync(new URL("./.cache/film.css", import.meta.url), css);
}
