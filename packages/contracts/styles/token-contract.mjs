// WCAG relative luminance on solid sRGB tokens. Rendered contrast is UNMEASURED.
export function contrast(foreground, background) {
  const luminance = (hex) => {
    const rgb = hex
      .slice(1)
      .match(/../g)
      .map((v) => {
        const channel = parseInt(v, 16) / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
    return rgb.reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

export function resolve(source, path, mode = "light", seen = new Set()) {
  if (seen.has(path)) throw new Error(`Circular alias: ${path}`);
  seen.add(path);
  const get = (object, key) => key.split(".").reduce((node, part) => node?.[part], object);
  const token =
    (mode === "dark" && path.startsWith("semantic.") ? get(source.dark, path.slice(9)) : null) ??
    get(source, path);
  if (!token || !("$value" in token)) throw new Error(`Missing token: ${path}`);
  const value = token.$value;
  const alias = typeof value === "string" && value.match(/^\{([^}]+)\}$/);
  return alias ? resolve(source, alias[1], mode, seen) : value;
}

export function contrastRows(source) {
  const rows = [];
  for (const theme of ["light", "dark"]) {
    const pair = (fg, bg, minimum = 4.5) => {
      const foreground = resolve(source, `semantic.${fg}`, theme);
      const background = resolve(source, `semantic.${bg}`, theme);
      rows.push({
        theme,
        pair: `${fg} / ${bg}`,
        foreground,
        background,
        ratio: contrast(foreground, background),
        minimum,
      });
    };
    for (const surface of ["page", "card", "raised"]) {
      for (const text of ["primary", "secondary", "tertiary", "link"])
        pair(`text.${text}`, `surface.${surface}`);
      for (const status of ["live", "warn", "ok"]) pair(`feedback.${status}`, `surface.${surface}`);
      pair("border.strong", `surface.${surface}`, 3);
      pair("focus.ring", `surface.${surface}`, 3);
    }
    for (const state of ["primary", "primary-hover", "primary-press"])
      pair("text.on-action", `action.${state}`);
    pair("text.on-destructive", "action.destructive");
    pair("text.on-selection", "surface.selected");
  }
  return rows;
}
