import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { MerchantScriptReview } from "../../src/components/studio/MerchantScriptReview";
import { api } from "../../src/api";
import type { MerchantPreparation } from "../../src/types";
import "../../src/styles.scss";
import "../../src/studio-experience.scss";
import "../../src/components/studio/guided-studio.scss";

const text = "Sản phẩm có thông tin đã duyệt.\n\nThanh toán khi nhận hàng.";
const source = {
  id: "blocks-preparation",
  product_ids: ["product"],
  items: {
    product: {
      state: "DRAFT",
      current_version_id: "v1",
      current_version: {
        id: "v1",
        display_text: text,
        parts: [{ segment_index: 4, display_text: text }],
      },
    },
  },
  merchant_scope: { fact_source: "fixture", product_facts_version: "1" },
} as unknown as MerchantPreparation;
api.getProduct = async () => ({ name: "Sản phẩm thử", price_vnd: 199000, claims: [] }) as never;
const noop = async () => {};

function Fixture() {
  const [preparation, setPreparation] = useState(source);
  const [calls, setCalls] = useState(0);
  return (
    <>
      <output aria-label="Số lần gọi AI" hidden>
        {calls}
      </output>
      <MerchantScriptReview
        tenantID="fixture"
        sessionID="blocks"
        preparation={preparation}
        runtimeActive
        canOperate
        busy={false}
        onCreate={noop}
        onGenerate={async () => false}
        onCancelGenerate={noop}
        onResume={noop}
        onSaveDrafts={async () => true}
        onSubmit={noop}
        onApprove={noop}
        onBind={noop}
        onRegeneratePart={async (_product, segmentIndex, versionID) => {
          if (segmentIndex !== 4 || versionID !== preparation.items.product.current_version?.id)
            throw Error("Wrong regeneration target");
          setCalls((n) => n + 1);
          const mode = new URL(location.href).searchParams.get("result");
          if (mode === "throw") throw Error("part_provider_unavailable");
          if (mode === "refresh-failure") {
            const refreshed = structuredClone(preparation);
            refreshed.items.product.current_version!.display_text =
              "Bản cập nhật không được ghi đè ô đang xem";
            refreshed.items.product.current_version!.parts = [];
            setPreparation(refreshed);
            return null;
          }
          if (mode !== "success") return null;
          const next = structuredClone(preparation);
          next.items.product.current_version = {
            ...next.items.product.current_version!,
            id: "v2",
            display_text: "Bản AI mới.\n\nThanh toán khi nhận hàng.",
            parts: [{ segment_index: 4, display_text: "Bản AI mới.\n\nThanh toán khi nhận hàng." }],
          } as never;
          setPreparation(next);
          return next;
        }}
      />
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Fixture />);
