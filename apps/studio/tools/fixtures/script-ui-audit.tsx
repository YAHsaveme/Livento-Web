// Browser-test entry (script creation layout audit): the real MerchantScriptReview inside the real app
// shell with every stylesheet main.tsx loads. ?case=parts|exhausted|approved|gate|running|noperm|empty|waiting
import { createRoot } from "react-dom/client";
import { api } from "../../src/api";
import { MerchantScriptReview } from "../../src/components/studio/MerchantScriptReview";
import type { MerchantPreparation, MerchantScriptPart, ScriptGeneration } from "../../src/types";
import "@livento/web-contract/tokens.scss";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/site/site.scss";
import "../../src/styles/_p1-console.scss";
import "../../src/styles/_customer-ready.scss";
import "../../src/styles/_ui-polish.scss";
import "@livento/web-contract/brand.scss";
import "../../src/components/studio/guided-studio.scss";

const query = new URL(location.href).searchParams;
const mode = query.get("case") || "parts";
const brief = { schema_version: 1, role: "highlight", speech_act: "recap", purpose: "Nhắc lại" };
const long =
  "Chào cả nhà, hôm nay mình giới thiệu áo khoác denim dáng rộng, chất vải dày dặn, mặc ba mùa đều ổn. Áo có hai túi trước, một túi trong, cúc đồng không gỉ. Bạn nào thích phong cách trẻ trung thì chốt ngay nhé.";
const base: MerchantScriptPart[] = [
  { segment_index: 0, display_text: long, part_id: "a1", segment_id: "s1", brief, source: "llm" },
  {
    segment_index: 1,
    display_text: "Áo khoác denim giá 180.000 đ. Bảo hành 7 ngày.",
    part_id: "a2",
    segment_id: "s2",
    brief,
    source: "fallback",
    fallback_reason_code: "coverage_missing",
    needs_regeneration: true,
  },
  {
    segment_index: 2,
    display_text: "Phần này mình tự viết lại cho gần gũi hơn.",
    part_id: "a3",
    segment_id: "s3",
    source: "manual",
  },
  {
    segment_index: 3,
    display_text: "Giao toàn quốc trong hai đến ba ngày.",
    part_id: "a4",
    segment_id: "s4",
    brief,
    source: "fallback",
    fallback_reason_code: "provider_unavailable",
    needs_regeneration: true,
  },
  {
    segment_index: 4,
    display_text: "Cảm ơn cả nhà.",
    part_id: "a5",
    segment_id: "s5",
    brief,
    source: "llm",
  },
];
const state = mode === "approved" ? "APPROVED" : mode === "gate" ? "GATE_FAILED" : "DRAFT";
const mk = (parts: MerchantScriptPart[], id: string) => ({
  state,
  current_version_id: id,
  current_version: {
    id,
    display_text: parts.map((p) => p.display_text).join("\n\n"),
    parts,
  },
  ...(mode === "gate"
    ? { gate: { violations: [{ rule_id: "price_mismatch" }, { rule_id: "too_long" }] } }
    : {}),
});
const prep = {
  id: "ui-audit",
  product_ids: ["denim", "quan"],
  items: {
    denim: mk(base, "v1"),
    quan: mk(
      [
        {
          segment_index: 0,
          display_text: "Quần kaki giá 199.000 đ.",
          part_id: "q1",
          segment_id: "qs1",
          brief,
          source: "llm",
        },
      ],
      "q1",
    ),
  },
  merchant_scope: { fact_source: "fixture", product_facts_version: "1" },
} as unknown as MerchantPreparation;
api.getProduct = async (_t: string, id: string) =>
  ({
    name: id === "quan" ? "Quần kaki" : "Áo khoác denim",
    price_vnd: id === "quan" ? 199000 : 180000,
    claims: [{ status: "approved", claim_text: "Bảo hành 7 ngày" }],
  }) as never;
const noop = async () => {};
const progress: ScriptGeneration = {
  status: mode === "running" ? "running" : "succeeded",
  total: 2,
  done: mode === "running" ? 1 : 2,
  products: [],
  remaining_generations: 2,
  generation_limit: 3,
  remaining_part_generations: mode === "exhausted" ? 0 : 7,
  part_generation_limit: 10,
  target_duration_s: 240,
};

createRoot(document.getElementById("root")!).render(
  <div className="app-shell" style={{ display: "block" }}>
    <main className="content-grid" style={{ maxWidth: 1200, padding: 16, margin: "0 auto" }}>
      <section className="studio-editor" style={{ minHeight: 0 }}>
        <div className="guided-studio">
          <MerchantScriptReview
            tenantID="fixture"
            sessionID="audit"
            preparation={mode === "empty" || mode === "waiting" ? null : prep}
            runtimeActive={mode !== "waiting"}
            canOperate={mode !== "noperm"}
            busy={mode === "running"}
            onCreate={noop}
            onGenerate={async () => false}
            onCancelGenerate={noop}
            onResume={async (set: (p: ScriptGeneration) => void) => set(progress)}
            onSaveDrafts={async () => true}
            onSubmit={noop}
            onApprove={noop}
            onBind={noop}
            onRegeneratePart={async () => ({ needs_intent: true as const })}
          />
        </div>
      </section>
    </main>
  </div>,
);
