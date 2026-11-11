import { useState } from "react";
import { api } from "../../api";
import { type Option } from "./briefOptions";
import {
  BUY_PLAN_HREF,
  HARD_MIN_SIDE_PX,
  MAX_REFERENCE_VIDEO_SECONDS,
  NO_ALPHA_TEXT,
  blurWarning,
  fileTypeError,
  hasAlphaChannel,
  laplacianVariance,
  orderErrorText,
  sideBlockError,
  sizeWarnings,
  type MediaOrderConfig,
  type UploadKind,
} from "./model";

export type Notice = { tone: "good" | "danger"; text: string; buyPlan?: boolean } | null;

export function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null;
  return (
    <p
      className={`media-orders__notice is-${notice.tone}`}
      role={notice.tone === "danger" ? "alert" : "status"}
    >
      {notice.text}
      {notice.buyPlan && (
        <>
          {" "}
          <a href={BUY_PLAN_HREF} target="_blank" rel="noopener noreferrer">
            Mua thêm gói
          </a>
        </>
      )}
    </p>
  );
}

interface Inspection {
  warnings: string[];
  block?: string; // chặn cứng: file không được gắn vào đơn
  minSide?: number;
}

// Soft client-side checks on an image: small size, blur, logo alpha. Only a very small side blocks.
async function inspectImage(file: File, kind: UploadKind): Promise<Inspection> {
  try {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const block = kind === "product" ? sideBlockError(bitmap.width, bitmap.height) : null;
    const warnings = kind === "product" ? sizeWarnings(bitmap.width, bitmap.height) : [];
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(3, Math.round(bitmap.width * scale));
    const h = Math.max(3, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx && !block) {
      ctx.drawImage(bitmap, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      if (kind === "logo") {
        if (!hasAlphaChannel(px)) warnings.push(NO_ALPHA_TEXT);
      } else if (kind === "product") {
        const gray = new Float32Array(w * h);
        for (let i = 0; i < gray.length; i++)
          gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
        warnings.push(...blurWarning(laplacianVariance(gray, w, h)));
      }
    }
    bitmap.close();
    return { warnings, block: block ?? undefined, minSide: kind === "product" ? side : undefined };
  } catch {
    return { warnings: [] }; // an unreadable preview is not a reason to refuse the photo
  }
}

// Reads the duration with a <video> element; refuses only when it is known to be too long.
function inspectVideo(file: File): Promise<Inspection> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    const done = (i: Inspection) => {
      URL.revokeObjectURL(url);
      resolve(i);
    };
    v.preload = "metadata";
    v.onloadedmetadata = () =>
      done(
        Number.isFinite(v.duration) && v.duration > MAX_REFERENCE_VIDEO_SECONDS + 0.5
          ? {
              warnings: [],
              block: `Video dài ${Math.round(v.duration)} giây. Video tham khảo tối đa ${MAX_REFERENCE_VIDEO_SECONDS} giây.`,
            }
          : { warnings: [] },
      );
    v.onerror = () => done({ warnings: [] });
    setTimeout(() => done({ warnings: [] }), 8000);
    v.src = url;
  });
}

export interface UploadItem {
  localID: string;
  name: string;
  state: "uploading" | "done" | "error";
  fileID?: string;
  warnings: string[];
  error?: string;
  minSide?: number;
}

// Upload state per slot (kind). Files go to storage as soon as they are chosen. Shared with the
// "Cần bổ sung" reply, which uses the default kind (product).
export function useUploads(
  tenantID: string,
  config: MediaOrderConfig,
  maxFiles: number,
  kind: UploadKind = "product",
) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [overflow, setOverflow] = useState("");
  const noun = kind === "reference_video" ? "video" : "ảnh";
  async function add(list: FileList | null) {
    if (!list) return;
    const room = Math.max(0, maxFiles - items.length);
    const chosen = Array.from(list).slice(0, room);
    setOverflow(list.length > room ? `Tối đa ${maxFiles} ${noun} cho mục này.` : "");
    for (const file of chosen) {
      const localID = crypto.randomUUID();
      const bad = fileTypeError(file.type, file.size, config, kind, file.name);
      if (bad) {
        setItems((v) => [
          ...v,
          { localID, name: file.name, state: "error", warnings: [], error: bad },
        ]);
        continue;
      }
      setItems((v) => [...v, { localID, name: file.name, state: "uploading", warnings: [] }]);
      const patch = (p: Partial<UploadItem>) =>
        setItems((v) => v.map((i) => (i.localID === localID ? { ...i, ...p } : i)));
      // Inspect first: a refused file (too small / too long) is never uploaded.
      const info = await (kind === "reference_video"
        ? inspectVideo(file)
        : inspectImage(file, kind));
      if (info.block) {
        patch({ state: "error", error: info.block });
        continue;
      }
      patch({ warnings: info.warnings, minSide: info.minSide });
      try {
        patch({ state: "done", fileID: await api.uploadMediaOrderFile(tenantID, file, kind) });
      } catch (error) {
        patch({ state: "error", error: orderErrorText(error).text });
      }
    }
  }
  const remove = (localID: string) => setItems((v) => v.filter((x) => x.localID !== localID));
  const clear = () => setItems([]);
  const done = items.filter((i) => i.state === "done" && i.fileID);
  const sides = done.flatMap((i) => (i.minSide ? [i.minSide] : []));
  return {
    items,
    overflow,
    add,
    remove,
    clear,
    readyIDs: done.map((i) => i.fileID as string),
    ready: done.map((i) => ({ id: i.fileID as string, name: i.name })),
    minSide: sides.length ? Math.min(...sides) : null,
    uploading: items.some((i) => i.state === "uploading"),
    failed: items.some((i) => i.state === "error"),
  };
}
export type Uploads = ReturnType<typeof useUploads>;

// Biểu tượng nhỏ cho khối cảnh báo (vàng) và lỗi (đỏ), không chỉ dựa vào màu.
function MsgIcon({ kind }: { kind: "warn" | "error" }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden focusable="false">
      <path
        d={
          kind === "warn"
            ? "M12 4 2.8 20h18.4L12 4Zm0 6v5m0 3v.01"
            : "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5v5m0 3v.01"
        }
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export const ACCEPT: Record<UploadKind, (config: MediaOrderConfig) => string> = {
  product: (c) => c.inputContentTypes.join(","),
  reference: () => "image/jpeg,image/png,image/webp",
  logo: () => "image/png",
  reference_video: () => "video/mp4,video/quicktime",
};

export function UploadPicker({
  label,
  hint,
  uploads,
  accept,
  maxFiles,
  error,
  onChange,
  multiple = true,
}: {
  label: string;
  hint?: string;
  uploads: Uploads;
  accept: string;
  maxFiles: number;
  error?: string;
  onChange?: () => void;
  multiple?: boolean;
}) {
  const { items } = uploads;
  return (
    <div className="media-orders__field media-orders__upload">
      <span>{label}</span>
      {hint && <small className="media-orders__hint">{hint}</small>}
      <div className={`media-orders__drop${items.length >= maxFiles ? " is-disabled" : ""}`}>
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden focusable="false">
          <path
            d="M12 16V5m0 0-4 4m4-4 4 4M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <strong>Chọn ảnh hoặc kéo thả</strong>
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={items.length >= maxFiles}
          aria-label={label}
          onChange={(e) => {
            onChange?.();
            void uploads.add(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      {maxFiles <= 0 && (
        <small className="media-orders__warn">
          Đơn đã đủ số ảnh tối đa nên không thể thêm ảnh. Bạn vẫn có thể gửi câu trả lời bằng chữ.
        </small>
      )}
      {error && <small className="media-orders__error">{error}</small>}
      {uploads.overflow && <small className="media-orders__error">{uploads.overflow}</small>}
      <ul className="media-orders__files">
        {items.map((i) => (
          <li key={i.localID} className={`is-${i.state}`}>
            <span className="media-orders__file-name">{i.name}</span>
            {i.state === "uploading" && (
              <span className="media-orders__file-state">Đang tải lên…</span>
            )}
            {i.state === "done" && (
              <span className="media-orders__file-state is-done">Đã tải lên</span>
            )}
            {i.state === "error" && (
              <p className="media-orders__file-msg is-error">
                <MsgIcon kind="error" />
                <span>{i.error}</span>
              </p>
            )}
            {i.warnings.map((w) => (
              <p key={w} className="media-orders__file-msg is-warn">
                <MsgIcon kind="warn" />
                <span>{w}</span>
              </p>
            ))}
            <button
              type="button"
              className="studio-secondary-button"
              onClick={() => {
                onChange?.();
                uploads.remove(i.localID);
              }}
            >
              {i.state === "error" ? "Bỏ file lỗi" : "Bỏ file"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export const MIN_SIDE_HINT = `Cạnh ngắn từ ${HARD_MIN_SIDE_PX} px (nên từ 1000 px)`;

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="media-orders__field">
      <span>{label}</span>
      {hint && <small className="media-orders__hint">{hint}</small>}
      {children}
      {error && <small className="media-orders__error">{error}</small>}
    </label>
  );
}

// Dropdown từ danh sách mã/nhãn. `optional` thêm dòng trống "Không chọn" (trường không bắt buộc).
export function ChoiceField({
  label,
  value,
  options,
  onChange,
  error,
  optional,
  hint,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  error?: string;
  optional?: boolean;
  hint?: string;
}) {
  return (
    <Field label={optional ? `${label} (không bắt buộc)` : label} error={error} hint={hint}>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {(optional || !value) && <option value="">{optional ? "Không chọn" : "Hãy chọn"}</option>}
        {options.map((o) => (
          <option key={o.code} value={o.code}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

// Chọn nhiều bằng ô tích.
export function ChipsField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string[];
  options: Option[];
  onChange: (v: string[]) => void;
}) {
  return (
    <fieldset className="media-orders__fieldset">
      <legend>{label} (không bắt buộc)</legend>
      {options.map((o) => (
        <label key={o.code} className="media-orders__choice">
          <input
            type="checkbox"
            checked={value.includes(o.code)}
            onChange={(e) =>
              onChange(e.target.checked ? [...value, o.code] : value.filter((c) => c !== o.code))
            }
          />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}

// Thẻ chọn một (radio dạng thẻ): chạm cả thẻ để chọn; mẫu màu tạm (`swatch`) cho phong cách.
export function ChoiceCards({
  legend,
  value,
  options,
  onChange,
  error,
  required,
  columns,
}: {
  legend: string;
  value: string;
  options: Array<Option & { hint?: string; swatch?: string }>;
  onChange: (v: string) => void;
  error?: string;
  required?: boolean;
  columns?: 2 | 3;
}) {
  const name = `cards-${legend}`;
  return (
    <fieldset className="media-orders__fieldset">
      <legend>{required ? legend : `${legend} (không bắt buộc)`}</legend>
      <div className={`media-orders__cards${columns === 3 ? " is-3" : ""}`}>
        {options.map((o) => (
          <label
            key={o.code}
            className={`media-orders__card${value === o.code ? " is-selected" : ""}`}
          >
            <input
              type="radio"
              name={name}
              value={o.code}
              checked={value === o.code}
              onChange={() => onChange(o.code)}
            />
            {o.swatch && (
              <span className="media-orders__swatch" style={{ background: o.swatch }} aria-hidden />
            )}
            <span className="media-orders__card-text">
              <strong>{o.label}</strong>
              {o.hint && <small>{o.hint}</small>}
            </span>
          </label>
        ))}
      </div>
      {error && <small className="media-orders__error">{error}</small>}
    </fieldset>
  );
}

// Bộ đếm số lượng: nút - và + lớn cho ngón tay, giá trị nằm giữa.
export function Stepper({
  label,
  value,
  min = 0,
  max,
  onChange,
  error,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (n: number) => void;
  error?: string;
}) {
  return (
    <div className="media-orders__field is-row">
      <span id={`stp-${label}`}>{label}</span>
      <div className="media-orders__stepper" role="group" aria-labelledby={`stp-${label}`}>
        <button
          type="button"
          aria-label={`Giảm ${label}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - 1))}
        >
          −
        </button>
        <output aria-live="polite">{value}</output>
        <button
          type="button"
          aria-label={`Tăng ${label}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          +
        </button>
      </div>
      {error && <small className="media-orders__error">{error}</small>}
    </div>
  );
}

// Thanh bước 1 / 2 / 3. Chỉ quay lại được các bước đã qua (đi tiếp phải qua nút "Tiếp tục" để kiểm tra).
export function StepBar({
  steps,
  current,
  onGo,
}: {
  steps: string[];
  current: number;
  onGo: (step: number) => void;
}) {
  return (
    <ol className="media-orders__steps" aria-label="Các bước đặt đơn">
      {steps.map((name, i) => {
        const n = i + 1;
        return (
          <li
            key={name}
            className={n === current ? "is-current" : n < current ? "is-done" : undefined}
            aria-current={n === current ? "step" : undefined}
          >
            <button type="button" disabled={n >= current} onClick={() => onGo(n)}>
              <span className="media-orders__step-no">{n}</span>
              <span>{name}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
