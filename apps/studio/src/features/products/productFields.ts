import type { ProductClaim } from "../../types";

// What KOL AI may say about a product is a list of short statements ("claims"). The form asks for them
// in guided groups instead of one empty box, so a first-time shop owner knows what to write and the AI
// gets enough material for a lively script. Each group is saved as claims of one type.

export const claimMinLength = 5;
export const claimMaxLength = 500;
// The AI context keeps at most this many statements per product.
export const maxClaimsPerProduct = 40;
export const PRODUCT_IN_USE_MESSAGE =
  "Sản phẩm đang dùng trong một phiên đã kết nối avatar, chưa sửa được lúc này.";
export const NO_SELLABLE_PRODUCTS_MESSAGE =
  "Chưa có sản phẩm đang bán trong danh sách. Cần ít nhất một sản phẩm ở trạng thái Đang bán hoặc Hết hàng. Hãy đổi trạng thái hoặc chọn sản phẩm khác.";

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
  if (total > maxClaimsPerProduct)
    return `Mỗi sản phẩm tối đa ${maxClaimsPerProduct} dòng thông tin (hiện có ${total}). Hãy gộp bớt các dòng gần giống nhau.`;
  return discountProblem(typedLines(values, extra));
}

interface TypedLine {
  field: ProductField;
  line: string;
}

function typedLines(values: Record<string, string>, extra: string): TypedLine[] {
  return allProductFields.flatMap((field) =>
    parseLines(
      field.type === "feature" ? `${values[field.type] || ""}\n${extra}` : values[field.type] || "",
    ).map((line) => ({ field, line })),
  );
}

// Lowercase, accents and đ removed: the view the rules below match on.
const foldText = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .replace(/đ/g, "d");

// A 100% product discount blocks the save (the API answers PRODUCT_INVALID); contradicting return/warranty
// statements only warn (the API saves them and the Runtime script skips them). Copies the API
// (ai-host-service usecase product_rules.go) and the Runtime planner (unsafe_claims). Change all together.
const policyKinds: Record<string, RegExp> = {
  return: /\bdoi tra\b|\bdoi hang\b|\btra hang\b|\btra lai\b|\bhoan tien\b|\bhoan lai\b/,
  warranty: /\bbao hanh\b/,
};
const policyNo =
  /\bmien (?:doi|tra)\b|\bkhong (?:duoc |ho tro |cho |chap nhan )?(?:doi|tra|hoan|bao hanh)\b/;
const policyYes =
  /\b(?:duoc|co|ho tro|cho phep|mien phi) (?:doi|tra|hoan|bao hanh)\b|\b(?:doi|tra|hoan)\b[^.?]*?\b(?:duoc|mien phi)\b|\bbao hanh \d/;
const answerYes = /^\W*(?:duoc|co|vang|da|dung)\b/;
const answerNo = /^\W*(?:khong|chua)\b/;
// A denial with a scope ("không bảo hành khi rơi vỡ") qualifies a promise instead of contradicting it.
const policyScope = /\b(?:khi|neu|tru|ngoai tru|doi voi|sau|qua|bi|da|pin|phu kien|\d+)\b/;
const freeDiscount = /\bgiam\s*(?:gia\s*)?(?:100|[1-9]\d{2,})\s*%/;
const freeDiscountOk = /\b(?:ship|phi|van chuyen|giao hang)\b/;

function policyPolarity(folded: string): "yes" | "no" | "" {
  const q = folded.lastIndexOf("?");
  if (q >= 0) {
    const answer = folded.slice(q + 1);
    return answerNo.test(answer) ? "no" : answerYes.test(answer) ? "yes" : "";
  }
  if (policyNo.test(folded)) return policyScope.test(folded) ? "" : "no";
  return policyYes.test(folded) ? "yes" : "";
}

function discountProblem(lines: TypedLine[]): string {
  for (const entry of lines) {
    const folded = foldText(entry.line);
    if (freeDiscount.test(folded) && !freeDiscountOk.test(folded))
      return `Mục “${entry.field.label}”: dòng “${entry.line}” giảm từ 100% trở lên thì sản phẩm thành miễn phí. Hãy sửa mức giảm, hoặc ghi rõ là giảm phí ship.`;
  }
  return "";
}

function contradictionWarnings(lines: TypedLine[], folded: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const polarity = policyPolarity(folded[i]);
    if (!polarity) continue;
    for (let j = i + 1; j < lines.length; j++) {
      const other = policyPolarity(folded[j]);
      if (!other || other === polarity) continue;
      if (Object.values(policyKinds).some((rx) => rx.test(folded[i]) && rx.test(folded[j])))
        out.push(
          `Hai dòng mâu thuẫn nhau: “${lines[i].line}” (mục “${lines[i].field.label}”) và “${lines[j].line}” (mục “${lines[j].field.label}”). Vẫn lưu được, nhưng kịch bản sẽ bỏ qua các dòng mâu thuẫn; nên giữ một trong hai.`,
        );
    }
  }
  return out;
}

const stopWords = new Set(
  "la va cua cho co duoc cac nhung mot nay do de voi trong tren o tai tu den nen thi ma cung rat se da dang boi nhu khi neu hay hoac chiec cai".split(
    " ",
  ),
);
const vagueText = /\b(?:tu nhien|an toan|chinh hang)\b|100\s*%/;
const maxWarnings = 5;

// Things worth a second look that never block the save: near-duplicate lines, vague trust words, a
// quoted name that is not the product's name. Shown under the form; the owner decides.
export function softWarnings(
  values: Record<string, string>,
  extra: string,
  productName: string,
): string[] {
  const lines = typedLines(values, extra);
  const folded = lines.map((entry) => foldText(entry.line));
  const words = folded.map(
    (text) => new Set(foldWords(text).filter((w) => !stopWords.has(w) && !/^\d+$/.test(w))),
  );
  const out: string[] = contradictionWarnings(lines, folded);
  for (let i = 0; i < lines.length; i++) {
    const { field, line } = lines[i];
    if (
      (field.type === "compliance" || field.type === "ingredient") &&
      vagueText.test(folded[i]) &&
      foldWords(folded[i]).length <= 5
    )
      out.push(
        `Mục “${field.label}”: “${line}” còn chung chung. Nên ghi cụ thể (chất liệu, giấy tờ, chứng nhận) hoặc bỏ dòng này.`,
      );
    const quoted = /^ten la\s*["“'‘](.+?)["”'’]/.exec(folded[i]);
    if (quoted && !foldText(productName).includes(quoted[1].trim()))
      out.push(
        `Dòng “${line}” nói một tên khác tên sản phẩm. Người dẫn AI sẽ đọc đúng như vậy; hãy kiểm tra lại.`,
      );
    for (let j = i + 1; j < lines.length; j++) {
      const small = Math.min(words[i].size, words[j].size);
      if (small < 3) continue;
      let shared = 0;
      for (const w of words[i]) if (words[j].has(w)) shared++;
      if (shared / small >= 0.6)
        out.push(
          `Hai dòng gần giống nhau: “${line}” và “${lines[j].line}”. Nên gộp thành một dòng.`,
        );
    }
  }
  return out.slice(0, maxWarnings);
}

// The brand pronunciation rules below copy the API (ai-host-service usecase clean +
// normalizePronunciation, domain CheckBrandPronunciation) step by step, so the form refuses exactly
// what the API refuses. Change both together. The server stays authoritative for exotic Unicode
// (casing such as Greek final sigma, Unicode table versions, stream-safe normalization): JS and Go
// can differ there, and the API then answers PRODUCT_INVALID, shown by pronunciationRejection.

// Go's unicode.IsSpace is the Unicode White_Space set; JS trim() also strips U+FEFF, Go does not.
const isSpace = (ch: string) => /^\p{White_Space}$/u.test(ch);
const trimSpace = (text: string) => text.replace(/^\p{White_Space}+|\p{White_Space}+$/gu, "");
const runeCount = (text: string) => [...text].length;

// Lowercase, decompose, drop non-spacing marks, đ -> d, split on anything not a letter or digit.
function foldWords(text: string): string[] {
  let out = "";
  for (const ch of text.toLowerCase().normalize("NFD")) {
    if (/\p{Mn}/u.test(ch)) continue;
    if (ch === "đ") out += "d";
    else if (/[\p{L}\p{Nd}]/u.test(ch)) out += ch;
    else out += " ";
  }
  return out.split(" ").filter(Boolean);
}

function containsWords(haystack: string[], needle: string[]): boolean {
  return needle.length > 0 && ` ${haystack.join(" ")} `.includes(` ${needle.join(" ")} `);
}

const pronunciationMaxChars = 120;
const pronunciationMaxSyllables = 8;

// How the AI host should say the brand ("Livento" -> "Lai-ven-to"). Returns the value the API will
// store (NFC, trimmed, a run of spaces/hyphens becomes "-" when it holds a hyphen, else " "; "" when
// nothing is left, which clears it) or the first problem, in words the owner can act on.
export function normalizeBrandPronunciation(
  brand: string,
  typed: string,
): { value: string; error: string } {
  const fail = (error: string) => ({ value: "", error });
  const charsError = "Cách đọc thương hiệu chỉ dùng chữ cái, dấu cách hoặc gạch nối.";
  const lengthError = `Cách đọc thương hiệu cần từ 2 đến ${pronunciationMaxChars} ký tự.`;
  const text = trimSpace(typed.normalize("NFC"));
  if (text.includes("\0")) return fail(charsError);
  if (runeCount(text) > 1000) return fail(lengthError);
  let out = "";
  let sep = "";
  let inWord = false;
  let syllables = 0;
  for (const ch of text) {
    if (/\p{L}/u.test(ch) || (inWord && /\p{M}/u.test(ch))) {
      if (!inWord) {
        if (syllables > 0) out += sep;
        syllables++;
        sep = "";
        inWord = true;
      }
      out += ch;
    } else if (ch === "-") {
      sep = "-";
      inWord = false;
    } else if (isSpace(ch)) {
      if (sep === "") sep = " ";
      inWord = false;
    } else {
      return fail(charsError);
    }
  }
  if (!out) return { value: "", error: "" };
  const length = runeCount(out);
  if (length < 2 || length > pronunciationMaxChars) return fail(lengthError);
  if (syllables > pronunciationMaxSyllables)
    return fail(`Cách đọc thương hiệu tối đa ${pronunciationMaxSyllables} âm tiết.`);
  if (!trimSpace(brand)) return fail("Hãy nhập thương hiệu trước khi nhập cách đọc thương hiệu.");
  if (containsWords(foldWords(out), foldWords(brand)))
    return fail(
      "Cách đọc không được chứa lại tên thương hiệu. Hãy viết theo âm đọc, ví dụ Lai-ven-to.",
    );
  return { value: out, error: "" };
}

// Message next to the pronunciation field when the product write failed with PRODUCT_INVALID while
// a pronunciation was sent. The form already checked every other field, so the pronunciation is the
// likely cause; the generic PRODUCT_INVALID text (name, price, stock) would not point to it.
export function pronunciationRejection(error: unknown, sent: string | undefined): string {
  const code = (error as { code?: unknown } | null)?.code;
  return code === "PRODUCT_INVALID" && sent
    ? "Hệ thống chưa nhận cách đọc thương hiệu này. Hãy viết lại chỉ bằng chữ cái tiếng Việt hoặc tiếng Anh thông dụng, dấu cách hoặc gạch nối, và không chứa lại tên thương hiệu."
    : "";
}

// The pronunciation part of the save payload, decided against the value last PERSISTED on the server
// (not the one the form opened with: an earlier half-finished save may have stored one). Sent when
// set, "" when clearing a persisted value, omitted otherwise: the API rejects unknown fields, so
// leaving it out keeps saves working against an API that predates the field.
export function brandPronunciationInput(
  value: string,
  persisted: string | undefined,
): { brand_pronunciation?: string } {
  return value || persisted ? { brand_pronunciation: value } : {};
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

const normalizeAmount = (value: string) => value.toLowerCase().normalize("NFC").replace(/\s+/g, "");

// Prices accept a currency suffix, for example "150.000đ" or "150000 vnd".
export function parseVndInput(value: string): number | null {
  return parseProductAmount(normalizeAmount(value).replace(/(?:đồng|dong|vnđ|vnd|đ|d)$/u, ""));
}

export function parseStockInput(value: string): number | null {
  return parseProductAmount(normalizeAmount(value));
}

// A whole amount, optionally written with grouping separators or a unit such as "199k" or "1tr2".
function parseProductAmount(s: string): number | null {
  const unit = /^(\d+)(?:[.,](\d+))?(k|nghìn|nghin|ngàn|ngan|tr|triệu|trieu)(\d*)$/u.exec(s);
  if (unit) {
    const [, whole, decimal, word, tail] = unit;
    // Three digits after the separator can be either a decimal or a thousands group.
    if (decimal !== undefined && (decimal.length === 3 || tail)) return null;
    const places = /^(?:k|ng)/.test(word) ? 3 : 6;
    const fraction = (decimal ?? tail).replace(/0+$/, "");
    if (fraction.length > places) return null;
    const amount = Number(whole + fraction.padEnd(places, "0"));
    return Number.isSafeInteger(amount) ? amount : null;
  }
  if (!/^\d+$/.test(s) && !/^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(s)) return null;
  const amount = Number(s.replace(/[.,]/g, ""));
  return Number.isSafeInteger(amount) ? amount : null;
}

export const PROMO_DATE_HINT = "Ghi rõ ưu đãi đến ngày nào (ví dụ: đến 30/11)";
export function hasPromoDate(text: string): boolean {
  // Common fractions followed by "giá" describe a price reduction.
  const dates = text
    .normalize("NFC")
    .matchAll(
      /(?:^|[^\d/])(?!(?:1\/[2-4]|2\/3|3\/4)\s*giá(?!\p{L}))(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?![\d/])/giu,
    );
  for (const [, rawDay, rawMonth, year] of dates) {
    // A bare "24/7" describes around-the-clock availability.
    if (!year && rawDay === "24" && rawMonth === "7") continue;
    const day = Number(rawDay);
    const month = Number(rawMonth);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    const maxDay = new Date(Date.UTC(Number(year ?? 2000), month, 0)).getUTCDate();
    if (day <= maxDay) return true;
  }
  return false;
}

export const needsPromoDate = (type: string, flags: readonly string[] = []): boolean =>
  type === "promotion" || flags.includes("time_limited");

// Already approved offers can stay as-is when editing other product information.
export function promotionDateProblem(
  values: Record<string, string>,
  approved: Iterable<string>,
): string {
  const known = new Set(approved);
  const line = parseLines(values.promotion || "").find(
    (text) => !known.has(text) && !hasPromoDate(text),
  );
  return line ? `Mục “Ưu đãi và điều kiện”: dòng “${line}”. ${PROMO_DATE_HINT}.` : "";
}
