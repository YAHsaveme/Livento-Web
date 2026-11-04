import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import * as api from "../src/assistant.ts";

test("mascot prioritizes request, error and handoff over reply and open state", () => {
  assert.equal(typeof api.assistantMascotState, "function");
  for (const open of [false, true])
    for (const loading of [false, true])
      for (const error of [false, true])
        for (const handoff of [false, true])
          for (const reply of [null, "speaking", "success"] as const) {
            assert.equal(
              api.assistantMascotState({ open, loading, error, handoff, reply }),
              loading
                ? "thinking"
                : error
                  ? "error"
                  : handoff
                    ? "handoff"
                    : (reply ?? (open ? "listening" : "idle")),
            );
          }
});
test("reply advances speaking to success then clears, using approved windows", () => {
  assert.equal(typeof api.nextAssistantReplyPhase, "function");
  assert.equal(api.nextAssistantReplyPhase("speaking"), "success");
  assert.equal(api.nextAssistantReplyPhase("success"), null);
  assert.equal(api.nextAssistantReplyPhase(null), null);
  assert.deepEqual(api.assistantPresentation.mascot.replyPhaseMs, { speaking: 900, success: 800 });
});

import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const require = createRequire(new URL("../../../apps/site/package.json", import.meta.url));
const sass = require("sass");
const postcss = require("postcss");
// fileURLToPath decodes %20, so a checkout path containing spaces compiles correctly.
const css = () =>
  postcss.parse(
    sass.compile(fileURLToPath(new URL("../styles/_assistant-presentation.scss", import.meta.url)))
      .css,
  );
test("LIVO uses explicit cinematic depth layers and four eye variants", () => {
  assert.deepEqual(api.assistantPresentation.spatialLayers, [
    "assistant-core-halo",
    "assistant-core-orbit assistant-core-orbit-rear",
    "assistant-core-glass",
    "assistant-core-inner",
    "assistant-core-light",
    "assistant-core-caustic",
    "assistant-core-orbit assistant-core-orbit-front",
    "assistant-core-face",
    "assistant-core-face assistant-core-face-narrow",
    "assistant-core-face assistant-core-face-smile",
    "assistant-core-face assistant-core-face-low",
  ]);
  assert.deepEqual(api.assistantPresentation.mascot.eyeVariantByState, {
    idle: "face",
    listening: "face",
    thinking: "narrow",
    speaking: "face",
    success: "smile",
    error: "low",
    handoff: "face",
  });
});

test("compiled LIVO visual matches the approved glass-starfield palette and front/back orbit depth", () => {
  const sheet = css();
  const declarations = (selector: string) => {
    const result: Record<string, string> = {};
    sheet.walkRules((r: any) => {
      if (!r.selectors?.includes(selector)) return;
      r.walkDecls((d: any) => {
        result[d.prop] = d.value;
      });
    });
    return result;
  };
  const root = declarations(".livento-assistant");
  const names = [
    "space-black",
    "night-navy",
    "deep-navy",
    "glass-navy",
    "cobalt",
    "electric-blue",
    "luminous-blue",
    "ice",
  ];
  assert.deepEqual(
    names.map((name) => root[`--assistant-${name}`]),
    names.map((name) => `var(--lv-assistant-${name})`),
  );
  const tokens = JSON.parse(
    readFileSync(new URL("../styles/tokens.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(
    names.map((name) => tokens.primitive.color[`assistant-${name}`]?.$value?.toUpperCase()),
    ["#020713", "#071124", "#102448", "#15305E", "#28477D", "#3A6AB2", "#649EE2", "#ACD7F8"],
  );
  for (const name of names) {
    assert.equal(tokens.semantic.assistant[name].$value, `{primitive.color.assistant-${name}}`);
    assert.equal(
      tokens.semantic.assistant[name].$extensions["livento.css"],
      `--lv-assistant-${name}`,
    );
  }
  const inner = declarations(".livento-assistant .assistant-core-inner");
  assert.match(inner.background ?? "", /var\(--assistant-space-black\)/);
  assert.match(inner.background ?? "", /radial-gradient/);
  assert.match(inner["box-shadow"] ?? "", /inset/);
  const rear = declarations(".livento-assistant .assistant-core-orbit-rear");
  const front = declarations(".livento-assistant .assistant-core-orbit-front");
  assert.equal(rear["z-index"], "-1");
  assert.equal(front["z-index"], "2");
  assert.notEqual(rear.transform, front.transform);
  const eye = declarations(".livento-assistant .assistant-core-face::before");
  assert.match(eye.background ?? "", /assistant-ice|assistant-luminous-blue/);
  assert.match(eye["box-shadow"] ?? "", /assistant-luminous-blue/);
});

test("reference fidelity adds specular glass, dense starfield and a luminous orbit segment", () => {
  const sheet = css();
  const declarations = (selector: string) => {
    const result: Record<string, string> = {};
    sheet.walkRules((r: any) => {
      if (!r.selectors?.includes(selector)) return;
      r.walkDecls((d: any) => {
        result[d.prop] = d.value;
      });
    });
    return result;
  };
  const glassSpecular = declarations(".livento-assistant .assistant-core-glass::before");
  assert.equal(glassSpecular.content, '""');
  assert.match(glassSpecular.background ?? "", /linear-gradient|radial-gradient/);
  assert.match(glassSpecular["box-shadow"] ?? "", /assistant-ice|assistant-luminous-blue/);
  const stars = declarations(".livento-assistant .assistant-core-inner::before");
  assert.equal(stars.content, '""');
  assert.ok((stars.background?.match(/radial-gradient/g) ?? []).length >= 6);
  assert.match(stars["mix-blend-mode"] ?? "", /screen/);
  const orbitHighlight = declarations(".livento-assistant .assistant-core-orbit::after");
  assert.equal(orbitHighlight.content, '""');
  assert.match(orbitHighlight["box-shadow"] ?? "", /assistant-ice|assistant-luminous-blue/);
});

test("listening luminosity uses non-animated brightness instead of overridden opacity or scale", () => {
  const sheet = css();
  const matching = (fragment: string) => {
    const values: Record<string, string> = {};
    sheet.walkRules((rule: any) => {
      if (!rule.selector?.includes(fragment)) return;
      rule.walkDecls((declaration: any) => {
        values[declaration.prop] = declaration.value;
      });
    });
    return values;
  };
  const light = matching("[data-assistant-mascot=listening] .assistant-core-light");
  const eyes = matching("[data-assistant-mascot=listening] .assistant-core-face::before");
  assert.match(light.filter ?? "", /brightness\(/);
  assert.match(eyes.filter ?? "", /brightness\(/);
  assert.equal(eyes.scale, undefined);
});

test("launcher gives the spatial core an explicit full-size grid track on touch layouts", () => {
  const sheet = css();
  const declarations: Record<string, string> = {};
  sheet.walkRules((rule: any) => {
    if (!rule.selectors?.includes(".livento-assistant .assistant-launcher")) return;
    rule.walkDecls((declaration: any) => {
      declarations[declaration.prop] = declaration.value;
    });
  });
  assert.equal(declarations["grid-template-columns"], "100%");
  assert.equal(declarations["grid-template-rows"], "100%");
});

test("compiled LIVO shell and capsule eyes share gaze without a translate transition", () => {
  const sheet = css();
  const declarations = (selector: string) => {
    const result: Record<string, string> = {};
    sheet.walkRules((r: any) => {
      for (let p = r.parent; p; p = p.parent) if (p.type === "atrule") return;
      if (r.selectors.includes(selector))
        r.walkDecls((d: any) => {
          result[d.prop] = d.value;
        });
    });
    return result;
  };
  assert.equal(
    declarations(".livento-assistant .assistant-core-glass")["border-radius"],
    "46% 48% 45% 47%/48% 46% 50% 45%",
  );
  assert.equal(declarations(".livento-assistant .assistant-core-face::before").width, "12.5%");
  const face = declarations(".livento-assistant .assistant-core-face");
  assert.ok(face.translate.includes("var(--assistant-gaze-x)"));
  assert.doesNotMatch(face.transition ?? "", /translate/);
  assert.equal(face["pointer-events"], "none");
  for (const state of [
    "idle",
    "listening",
    "thinking",
    "speaking",
    "success",
    "error",
    "handoff",
  ]) {
    const rules: any[] = [];
    sheet.walkRules((r: any) => {
      if (r.selector.includes("[data-assistant-mascot=" + state + "]")) rules.push(r);
    });
    assert.ok(rules.length, state);
  }
});

test("coarse pointer fallback freezes every non-eye layer animation", () => {
  const sheet = css();
  let frozen = "";
  sheet.walkRules((r: any) => {
    if (
      r.parent.type === "atrule" &&
      r.parent.params === "(hover: none), (pointer: coarse)" &&
      r.selector.includes(".assistant-core > span")
    )
      r.walkDecls((d: any) => {
        if (d.prop === "animation") frozen = d.value;
      });
  });
  assert.equal(frozen, "none");
});

test("coarse pointer freezes capsule blink and listening scale as well as orbit geometry", () => {
  const sheet = css();
  for (const pseudo of ["::before", "::after"]) {
    const values: Record<string, string> = {};
    sheet.walkRules((rule: any) => {
      if (
        rule.parent.type !== "atrule" ||
        rule.parent.params !== "(hover: none), (pointer: coarse)"
      )
        return;
      if (
        !rule.selectors.includes(
          ".livento-assistant[data-assistant-mascot] .assistant-core > span" + pseudo,
        )
      )
        return;
      rule.walkDecls((decl: any) => {
        values[decl.prop] = decl.value;
      });
    });
    assert.equal(values.animation, "none", pseudo + " blink");
    assert.equal(values.scale, "none", pseudo + " listening scale");
  }
});

test("mascot error eyes and launcher trim cannot import general theme colors", () => {
  const sheet = css();
  const colors: string[] = [];
  sheet.walkRules((rule: any) => {
    const mascot = rule.selectors.some(
      (selector: string) =>
        selector.includes(".assistant-core") ||
        selector === ".livento-assistant .assistant-launcher",
    );
    rule.walkDecls((decl: any) => {
      if (
        (mascot && /color|background|shadow|border|outline/.test(decl.prop)) ||
        decl.prop === "--assistant-launcher-depth"
      ) {
        colors.push(...(decl.value.match(/var\(--lv-(?!space-)[\w-]+\)/g) ?? []));
      }
    });
  });
  // The spec explicitly allows a near-white eye center; every other color is mascot-local.
  assert.deepEqual(
    [...new Set(colors)].filter((color) => color !== "var(--lv-white)"),
    [],
  );
});

test("launcher yields to a dominant crystalline shell and broad luminous ribbons", () => {
  const sheet = css();
  const base = (selector: string) => {
    const values: Record<string, string> = {};
    sheet.walkRules((rule: any) => {
      for (let parent = rule.parent; parent; parent = parent.parent)
        if (parent.type === "atrule") return;
      if (rule.selectors?.includes(".livento-assistant " + selector))
        rule.walkDecls((decl: any) => {
          values[decl.prop] = decl.value;
        });
    });
    return values;
  };
  const launcher = base(".assistant-launcher");
  assert.equal(launcher.background, "transparent", "no separate button disk");
  assert.equal(launcher.border, "0", "no outer button ring");
  assert.equal(launcher["box-shadow"], "none", "bloom belongs to mascot layers");
  assert.equal(launcher.width, "var(--lv-space-64)");
  assert.equal(launcher.height, "var(--lv-space-64)");
  const halo = base(".assistant-core-halo");
  assert.ok(parseFloat(halo.opacity) <= 0.6, "outer bloom stays subordinate, not a button ring");
  const mix = (value: string, token: string) =>
    [...value.matchAll(new RegExp(`var\\(--assistant-${token}\\) (\\d+)%`, "g"))].map((m) =>
      Number(m[1]),
    );
  const shell = base(".assistant-core-glass");
  const insets = shell.inset.split(/\s+/).map(parseFloat);
  assert.ok(
    insets.every((value) => value <= 2.5),
    "shell occupies at least 95% of target",
  );
  assert.match(shell.border, /calc\(var\(--assistant-hairline\) \* 3\)/, "thick crystalline rim");
  assert.ok(Math.max(...mix(shell.border, "ice")) >= 92, "ice-white rim");
  assert.ok((shell["box-shadow"].match(/inset/g) ?? []).length >= 5, "layered rim refraction");
  const inner = base(".assistant-core-inner");
  assert.ok(
    inner.inset
      .split(/\s+/)
      .map(parseFloat)
      .every((v) => v <= 9),
    "starfield fills shell",
  );
  const ribbon = base(".assistant-core-orbit");
  assert.match(
    ribbon.border,
    /calc\(var\(--assistant-hairline\) \* [34]\)/,
    "ribbons have visible breadth",
  );
  assert.match(ribbon.background ?? "", /linear-gradient/, "translucent ribbon material");
  assert.match(ribbon["box-shadow"], /inset/);
  assert.ok(Math.max(...mix(ribbon["box-shadow"], "luminous-blue")) >= 50, "ribbon glow is bright");
  const ribbonEdge = base(".assistant-core-orbit::after");
  assert.match(
    ribbonEdge["border-block-start"],
    /calc\(var\(--assistant-hairline\) \* [45]\)/,
    "leading ribbon edge reads as a band, not a wire",
  );
  assert.equal(base(".assistant-core-orbit-rear")["z-index"], "-1");
  assert.equal(base(".assistant-core-orbit-front")["z-index"], "2");
});
