import type { ProductClaim } from "../../types";

// What KOL AI may say about a product is a list of short statements ("claims"). The form asks for them
// in guided groups instead of one empty box, so a first-time shop owner knows what to write and the AI
// gets enough material for a lively script. Each group is saved as claims of one type.

export const claimMinLength = 5;
export const claimMaxLength = 500;
// The AI context keeps at most this many statements per product.
export const maxClaimsPerProduct = 40;

export interface ProductField {
  type: string;
  label: string;
  hint: string;
  example: string;
  // Counts toward the "enough information" hint.
  core: boolean;
}

export interface ProductFieldGroup {
  title: string;
  fields: ProductField[];
}

export const productFieldGroups: ProductFieldGroup[] = [
  {
    title: "Giới thiệu sản phẩm",
    fields: [
      {
        type: "feature",
        label: "Đặc điểm nổi bật",
        hint: "Kiểu dáng, màu sắc, kích cỡ có sẵn, điểm làm sản phẩm khác biệt.",
        example: "Áo cotton cổ tròn, có 3 màu: trắng, đen, xanh navy\nCó size M, L, XL",
        core: true,
      },
      {
        type: "ingredient",
        label: "Chất liệu và thành phần",
        hint: "Vải hoặc chất liệu, thành phần chính, xuất xứ.",
        example: "Vải cotton 100%, dày vừa, thấm hút tốt\nSản xuất tại Việt Nam",
        core: false,
      },
      {
        type: "benefit",
        label: "Lợi ích và phù hợp với ai",
        hint: "Người dùng được gì? Hợp với ai, dùng vào dịp nào?",
        example: "Mặc mát, thoải mái cả ngày\nHợp đi làm, đi chơi, mặc ở nhà",
        core: true,
      },
      {
        type: "usage",
        label: "Cách dùng, chọn size, bảo quản",
        hint: "Cách sử dụng, bảng size gợi ý, cách giặt hoặc bảo quản.",
        example: "Cao dưới 1m65 nên chọn size M\nGiặt máy nước lạnh, không dùng thuốc tẩy",
        core: true,
      },
    ],
  },
  {
    title: "Mua hàng",
    fields: [
      {
        type: "promotion",
        label: "Ưu đãi và điều kiện",
        hint: "Ghi rõ điều kiện và thời gian áp dụng. Chỉ ghi ưu đãi có thật.",
        example: "Giảm 20% vào thứ 4 đầu tháng\nMua 2 sản phẩm được tặng 1 móc khóa",
        core: true,
      },
      {
        type: "warranty",
        label: "Bảo hành và đổi trả",
        hint: "Thời gian, điều kiện đổi trả hoặc bảo hành.",
        example: "Miễn phí đổi trả trong 15 ngày nếu còn tem mác",
        core: true,
      },
      {
        type: "shipping",
        label: "Giao hàng và thanh toán",
        hint: "Phí ship, thời gian giao, hình thức thanh toán.",
        example: "Giao toàn quốc trong 2 đến 4 ngày\nĐược kiểm tra hàng khi nhận",
        core: false,
      },
    ],
  },
  {
    title: "Tạo tin cậy",
    fields: [
      {
        type: "compliance",
        label: "Chứng nhận và cam kết",
        hint: "Chỉ ghi điều có thật: chứng nhận, cam kết chất lượng, giấy tờ.",
        example: "Hàng chính hãng, có hóa đơn đầy đủ",
        core: false,
      },
      {
        type: "limitation",
        label: "Lưu ý khi mua (nói thật)",
        hint: "Điều khách nên biết trước. Nói thật giúp khách tin hơn và ít trả hàng.",
        example: "Hơi chật với người đùi to, nên lấy lớn hơn một size",
        core: true,
      },
      {
        type: "faq",
        label: "Khách hay hỏi",
        hint: "Câu khách hay hỏi kèm câu trả lời đúng.",
        example: "Có đổi size được không? Được, trong 15 ngày.",
        core: false,
      },
    ],
  },
];

export const allProductFields = productFieldGroups.flatMap((group) => group.fields);
export const fieldTypes = new Set(allProductFields.map((field) => field.type));

// One statement per line, empty lines dropped, repeated lines kept once.
export function parseLines(text: string): string[] {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
  }
  return lines;
}

// First problem in what the person typed, in words they can act on (empty when fine).
export function validateFields(values: Record<string, string>, extra: string): string {
  let total = 0;
  for (const field of allProductFields) {
    const lines = parseLines(
      field.type === "feature" ? `${values[field.type] || ""}\n${extra}` : values[field.type] || "",
    );
    total += lines.length;
    for (const line of lines) {
      if (line.length < claimMinLength)
        return `Mục “${field.label}”: dòng “${line}” quá ngắn (cần ít nhất ${claimMinLength} ký tự).`;
      if (line.length > claimMaxLength)
        return `Mục “${field.label}”: có dòng dài quá ${claimMaxLength} ký tự. Hãy tách thành hai dòng.`;
    }
  }
  if (total === 0) return "Hãy điền ít nhất một thông tin để người dẫn AI có gì để giới thiệu.";
  if (total > maxClaimsPerProduct)
    return `Mỗi sản phẩm tối đa ${maxClaimsPerProduct} dòng thông tin (hiện có ${total}). Hãy gộp bớt các dòng gần giống nhau.`;
  return "";
}

// Text of each group as it is on the server now: statements waiting for approval count too, because
// saving the form approves them.
export function valuesFromClaims(claims: ProductClaim[] | undefined): Record<string, string> {
  const byType: Record<string, string[]> = {};
  for (const claim of claims || []) {
    if (claim.status !== "approved" && claim.status !== "draft") continue;
    if (!fieldTypes.has(claim.claim_type)) continue;
    (byType[claim.claim_type] ||= []).push(claim.claim_text);
  }
  return Object.fromEntries(
    allProductFields.map((field) => [field.type, (byType[field.type] || []).join("\n")]),
  );
}

export interface ClaimPlan {
  approve: ProductClaim[];
  archive: ProductClaim[];
  create: string[];
}

// What to do on the server so that the claims of one type become exactly the typed lines, all approved.
// `shown` (id -> wording) limits what may be archived to statements exactly as this form displayed
// them: a statement somebody else added or reworded meanwhile is never removed just because it is not
// in the typed lines.
export function planClaimChanges(
  existing: ProductClaim[],
  type: string,
  desired: string[],
  shown?: ReadonlyMap<string, string>,
): ClaimPlan {
  const plan: ClaimPlan = { approve: [], archive: [], create: [] };
  const kept = new Set<string>();
  for (const claim of existing) {
    if (claim.claim_type !== type) continue;
    if (claim.status !== "approved" && claim.status !== "draft") continue;
    if (desired.includes(claim.claim_text) && !kept.has(claim.claim_text)) {
      kept.add(claim.claim_text);
      if (claim.status === "draft") plan.approve.push(claim);
    } else if (!shown || shown.get(claim.id) === claim.claim_text) {
      plan.archive.push(claim);
    }
  }
  for (const line of desired) if (!kept.has(line)) plan.create.push(line);
  return plan;
}

// How complete the information is, as a hint (never a block).
export function completeness(values: Record<string, string>, extra: string) {
  const core = allProductFields.filter((field) => field.core);
  const filled = core.filter(
    (field) =>
      parseLines(
        field.type === "feature"
          ? `${values[field.type] || ""}\n${extra}`
          : values[field.type] || "",
      ).length > 0,
  );
  return {
    filled: filled.length,
    total: core.length,
    missing: core.filter((field) => !filled.includes(field)),
  };
}
