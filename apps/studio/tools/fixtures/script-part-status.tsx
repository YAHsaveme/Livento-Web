import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { MerchantScriptReview } from "../../src/components/studio/MerchantScriptReview";
import { api } from "../../src/api";
import type { MerchantPreparation, MerchantScriptPart } from "../../src/types";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/components/studio/guided-studio.scss";

// ?legacy=1  server without the new fields   ?multi=1  two products
// ?result=success|fail|still-fallback  what "Tạo lại phần này" ends with
const query = new URL(location.href).searchParams;
const legacy = query.has("legacy");
const multi = query.has("multi");
const approved = query.has("approved");
const mode = query.get("result") || "success";

const base: MerchantScriptPart[] = [
  {
    segment_index: 0,
    display_text: "Chào cả nhà, hôm nay mình giới thiệu áo khoác denim.",
    part_id: "part:a1",
    segment_id: "segment:a1",
    brief: { schema_version: 1, role: "highlight", speech_act: "recap", purpose: "Nhắc lại" },
    source: "llm",
  },
  {
    segment_index: 1,
    display_text: "Áo khoác denim giá 180.000 đ. Bảo hành 7 ngày.",
    part_id: "part:a2",
    segment_id: "segment:a2",
    brief: { schema_version: 1, role: "highlight", speech_act: "recap", purpose: "Nhắc lại" },
    source: "fallback",
    fallback_reason_code: "coverage_missing",
    needs_regeneration: true,
  },
  {
    segment_index: 2,
    display_text: "Phần này mình tự viết lại cho gần gũi hơn.",
    part_id: "part:a3",
    segment_id: "segment:a3",
    source: "manual",
  },
  {
    segment_index: 3,
    display_text: "Giao toàn quốc trong hai đến ba ngày.",
    part_id: "part:a4",
    segment_id: "segment:a4",
    brief: { schema_version: 1, role: "highlight", speech_act: "recap", purpose: "Nhắc lại" },
    source: "fallback",
    fallback_reason_code: "provider_unavailable",
    needs_regeneration: true,
  },
];
const strip = (parts: MerchantScriptPart[]) =>
  parts.map(({ segment_index, display_text }) => ({ segment_index, display_text }));
// ?nobrief=1: the first AI part has no stored brief.
const parts = legacy
  ? strip(base)
  : query.has("nobrief")
    ? base.map((part, index) => (index === 0 ? { ...part, brief: null } : part))
    : base;
const item = (list: MerchantScriptPart[], id = "v1") => ({
  state: approved ? "APPROVED" : query.has("gate") ? "GATE_FAILED" : "DRAFT",
  // ?gate=1: the check failed. Part 1 has a price and a claim problem, one violation belongs to no part.
  gate: query.has("gate")
    ? {
        violations: [
          {
            rule_id: "CLAIM_PRICE",
            message:
              "Price '180.000 đ' is not among the authoritative product prices; verify before speaking.",
            segment_index: 1,
          },
          {
            rule_id: "CLAIM_FACTUAL",
            message:
              "Claim 'bảo hành 7 ngày' is not among the authoritative allowed claims; do not state it.",
            segment_index: 1,
          },
          { rule_id: "CLAIM_CONTRADICTION", message: "Conflicting facts.", segment_index: null },
        ],
      }
    : undefined,
  current_version_id: id,
  current_version: {
    id,
    display_text: list.map((part) => part.display_text).join("\n\n"),
    parts: list,
  },
});
const source = {
  id: "status-preparation",
  product_ids: multi ? ["denim", "quan"] : ["denim"],
  items: {
    denim: item(parts),
    ...(multi
      ? {
          quan: item(
            [
              {
                segment_index: 0,
                display_text: "Quần kaki giá 199.000 đ.",
                brief: {
                  schema_version: 1,
                  role: "intro",
                  speech_act: "introduce",
                  purpose: "Giới thiệu",
                },
                source: "fallback",
                fallback_reason_code: "unknown",
                part_id: "q1",
                segment_id: "qs1",
              },
            ],
            "q1",
          ),
        }
      : {}),
  },
  merchant_scope: { fact_source: "fixture", product_facts_version: "1" },
} as unknown as MerchantPreparation;
api.getProduct = async (_tenant: string, id: string) =>
  ({ name: id === "quan" ? "Quần kaki" : "Áo denim", price_vnd: 180000, claims: [] }) as never;
const noop = async () => {};

function Fixture() {
  const [preparation, setPreparation] = useState(source);
  const [calls, setCalls] = useState(0);
  const [chosen, setChosen] = useState("");
  const [saves, setSaves] = useState<string[]>([]);
  return (
    <>
      <output aria-label="Số lần gọi AI" hidden>
        {calls}
      </output>
      <output aria-label="Các lần lưu" hidden>
        {JSON.stringify(saves)}
      </output>
      <output aria-label="Ý đã chọn" hidden>
        {chosen}
      </output>
      <MerchantScriptReview
        tenantID="fixture"
        sessionID="status"
        preparation={preparation}
        runtimeActive
        canOperate
        busy={false}
        onCreate={noop}
        onGenerate={async () => false}
        onCancelGenerate={noop}
        onResume={noop}
        onSaveDrafts={async (drafts) => {
          // A server that issues ids: parts without an id get one, the rest keep theirs.
          setSaves((list) => [...list, JSON.stringify(drafts[0]?.parts ?? [])]);
          if (!query.has("save")) return true;
          const current = preparation.items.denim.current_version!;
          const next = structuredClone(preparation);
          const existing = current.parts as MerchantScriptPart[];
          const list = (drafts[0].parts ?? []).map((part, index) => {
            const old = existing.find((entry) => entry.part_id === part.part_id);
            return {
              segment_index: index,
              display_text: part.display_text,
              part_id: part.part_id || `part:${"ab12cd34".repeat(1)}${index}${saves.length}`,
              segment_id: part.segment_id || `segment:ab12cd34${index}${saves.length}`,
              source: old && old.display_text === part.display_text ? old.source : "manual",
            } as MerchantScriptPart;
          });
          next.items.denim.current_version = {
            ...current,
            id: `v${saves.length + 2}`,
            display_text: list.map((part) => part.display_text).join("\n\n"),
            parts: list,
          };
          next.items.denim.current_version_id = `v${saves.length + 2}`;
          setPreparation(next);
          return true;
        }}
        onSubmit={noop}
        onApprove={noop}
        onBind={noop}
        onRegeneratePart={async (_product, segmentIndex, _version, intent) => {
          setCalls((n) => n + 1);
          await new Promise((resolve) => setTimeout(resolve, 400));
          if (mode === "needs-intent-always" || (mode === "needs-intent" && !intent))
            return { needs_intent: true as const };
          if (intent) setChosen(intent);
          if (mode === "fail") throw Error("part_provider_unavailable");
          const next = structuredClone(preparation);
          const list = next.items.denim.current_version!.parts as MerchantScriptPart[];
          const target = list.find((part) => part.segment_index === segmentIndex)!;
          if (legacy) {
            target.display_text =
              "Áo khoác denim giá 180.000 đ, bảo hành 7 ngày, cả nhà yên tâm nhé.";
          } else if (mode === "success" || mode === "needs-intent") {
            target.display_text =
              "Áo khoác denim giá 180.000 đ, bảo hành 7 ngày, cả nhà yên tâm nhé.";
            target.source = "llm";
            target.fallback_reason_code = null;
            target.needs_regeneration = false;
          }
          next.items.denim.current_version!.id = "v2";
          next.items.denim.current_version_id = "v2";
          next.items.denim.current_version!.display_text = list
            .map((part) => part.display_text)
            .join("\n\n");
          setPreparation(next);
          return next;
        }}
      />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
