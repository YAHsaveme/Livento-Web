import React, { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { MerchantScriptReview } from "../../src/components/studio/MerchantScriptReview";
import { api } from "../../src/api";
import type { MerchantPreparation, MerchantPreparationItem } from "../../src/types";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/components/studio/guided-studio.scss";

const mode = new URL(location.href).searchParams.get("review") || "warnings";
const warning = {
  message: "Price '299.000d' differs.",
  rule_id: "CLAIM_PRICE",
  severity: "warning" as const,
  segment_index: 0,
};
const noop = async () => {};
const initial = {
  id: "review-preparation",
  product_ids: ["a", "b"],
  merchant_scope: {
    tenant_id: "fixture",
    business_session_id: "review",
    fact_source: "fixture",
    product_facts_version: "1",
    promotion_version: "1",
  },
  items: Object.fromEntries(
    ["a", "b"].map((id) => [
      id,
      {
        state: "REVIEWABLE",
        current_version_id: `old-${id}`,
        current_version: {
          id: `old-${id}`,
          display_text: `Nội dung ${id}`,
          spoken_text: `Nội dung ${id}`,
          parts: [
            {
              segment_index: 0,
              display_text: `Nội dung ${id}`,
              source: "llm",
              brief: { purpose: "intro" },
            },
          ],
        },
        needs_attention_count: id === "a" ? 0 : 1,
        gate: { state: "passed", violations: [warning, { ...warning, segment_index: null }] },
      },
    ]),
  ) as Record<string, MerchantPreparationItem>,
} as MerchantPreparation;
api.getProduct = async (_tenant, id) =>
  ({ name: `Sản phẩm ${id}`, price_vnd: 199000, claims: [] }) as never;

function Fixture() {
  const [preparation, setPreparation] = useState(initial);
  const saved = useRef(initial);
  const [calls, setCalls] = useState<string[]>([]);
  const [checkPending, setCheckPending] = useState(false);
  const finishCheck = useRef<(() => void) | null>(null);
  const record = (call: string) => setCalls((current) => [...current, call]);
  return (
    <>
      <output aria-label="Thao tác kịch bản">{JSON.stringify(calls)}</output>
      {checkPending && (
        <button type="button" onClick={() => finishCheck.current?.()}>
          Hoàn tất kiểm tra
        </button>
      )}
      <MerchantScriptReview
        tenantID="fixture"
        sessionID="review"
        preparation={preparation}
        canAuthor
        hasRuntime={false}
        canOperate
        busy={false}
        onCreate={noop}
        onGenerate={async () => false}
        onRegeneratePart={async () => null}
        onCancelGenerate={noop}
        onResume={noop}
        onReload={async () => {
          record("reload");
          setPreparation(structuredClone(saved.current));
          return true;
        }}
        onSaveDrafts={async (drafts) => {
          record("save");
          if (mode === "save-fail") return false;
          const next = structuredClone(saved.current);
          for (const draft of drafts) {
            next.items[draft.product_id].current_version!.display_text = draft.display_text;
            next.items[draft.product_id].current_version_id = `saved-${draft.product_id}`;
          }
          saved.current = next;
          setPreparation(next);
          return true;
        }}
        onSubmit={async () => {
          record("check");
          if (mode === "pending") {
            await new Promise<void>((resolve) => {
              finishCheck.current = resolve;
              setCheckPending(true);
            });
            setCheckPending(false);
          } else await new Promise((resolve) => setTimeout(resolve, 50));
          if (mode === "check-fail") return;
          const next = structuredClone(saved.current);
          for (const id of next.product_ids) {
            const item = next.items[id];
            item.current_version_id = `checked-${id}`;
            item.current_version!.id = `checked-${id}`;
            item.state =
              mode === "none" || mode === "warnings-only" || (mode === "partial" && id === "b")
                ? "GATE_FAILED"
                : "REVIEWABLE";
            if (mode === "blocked") item.current_version_id = "";
            if (item.state === "GATE_FAILED") {
              item.gate = {
                state: "gate_failed",
                violations: [
                  ...item.gate!.violations!,
                  ...(mode === "warnings-only"
                    ? []
                    : [
                        {
                          message: "Too long",
                          rule_id: "SPEECH_DURATION_SEGMENT",
                          segment_index: 0,
                        },
                      ]),
                ],
              };
            }
          }
          saved.current = next;
          setPreparation(next);
          return next;
        }}
        onApprove={async (ids, versions) => {
          record(`approve:${ids.join(",")}:${ids.map((id) => versions[id]).join(",")}`);
          const next = structuredClone(saved.current);
          ids.forEach((id) => {
            next.items[id].state = "APPROVED";
          });
          saved.current = next;
          setPreparation(next);
        }}
        onBind={noop}
      />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
