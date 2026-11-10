import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../../api";
import {
  BUY_PLAN_HREF,
  CONTROL_CHARS_TEXT,
  hasControlChars,
  FIX_REASONS,
  SAMPLES_PLACEHOLDER,
  TERMS_PLACEHOLDER,
  FIX_RULE_TEXT,
  blurWarning,
  buildCreateBody,
  canCancel,
  canDownloadResults,
  canReply,
  deliveryText,
  emptyForm,
  fileTypeError,
  fixAvailability,
  fixReasonLabel,
  fixStateText,
  laplacianVariance,
  orderErrorText,
  orderStatusNote,
  parseBalances,
  reuseKey,
  sizeWarnings,
  statusLabel,
  typeLabel,
  unitLabel,
  unitsFor,
  validateFix,
  validateOrder,
  type MediaOrder,
  type MediaOrderConfig,
  type OrderForm,
  type OrderType,
  type UnitBalances,
  ASPECT_RATIO_PRESETS,
} from "./model";
import {
  AVOID_OPTIONS,
  BACKGROUNDS,
  CATEGORIES,
  DURATIONS,
  IMAGE_ROLES,
  INPUT_ANGLES,
  LIGHTINGS,
  LOGO_MODES,
  MODEL_TYPES,
  MUSICS,
  OVERLAY_POSITIONS,
  PACES,
  PURPOSES,
  SUBTITLES,
  TONES,
  VOICES,
  type Option,
} from "./briefOptions";

type Tab = "photo" | "video" | "orders" | "info";
type Notice = { tone: "good" | "danger"; text: string; buyPlan?: boolean } | null;

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("vi-VN") : "");

function NoticeLine({ notice }: { notice: Notice }) {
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
          <a href={BUY_PLAN_HREF}>Mua thêm gói</a>
        </>
      )}
    </p>
  );
}

// Soft client-side checks on a product photo: small size and blur. Never blocks the upload.
async function inspectImage(file: File): Promise<string[]> {
  try {
    const bitmap = await createImageBitmap(file);
    const warnings = sizeWarnings(bitmap.width, bitmap.height);
    const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(3, Math.round(bitmap.width * scale));
    const h = Math.max(3, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(bitmap, 0, 0, w, h);
      const px = ctx.getImageData(0, 0, w, h).data;
      const gray = new Float32Array(w * h);
      for (let i = 0; i < gray.length; i++)
        gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
      warnings.push(...blurWarning(laplacianVariance(gray, w, h)));
    }
    bitmap.close();
    return warnings;
  } catch {
    return []; // an unreadable preview is not a reason to refuse the photo
  }
}

interface UploadItem {
  localID: string;
  name: string;
  state: "uploading" | "done" | "error";
  fileID?: string;
  warnings: string[];
  error?: string;
}

// Upload state shared by the order form and the "Cần bổ sung" reply.
function useUploads(tenantID: string, config: MediaOrderConfig, maxFiles: number) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [overflow, setOverflow] = useState("");
  async function add(list: FileList | null) {
    if (!list) return;
    const room = Math.max(0, maxFiles - items.length);
    const chosen = Array.from(list).slice(0, room);
    setOverflow(list.length > room ? `Tối đa ${maxFiles} ảnh cho lần gửi này.` : "");
    for (const file of chosen) {
      const localID = crypto.randomUUID();
      const bad = fileTypeError(file.type, file.size, config);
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
      void inspectImage(file).then((warnings) => patch({ warnings }));
      try {
        patch({ state: "done", fileID: await api.uploadMediaOrderFile(tenantID, file) });
      } catch (error) {
        patch({ state: "error", error: orderErrorText(error).text });
      }
    }
  }
  const remove = (localID: string) => setItems((v) => v.filter((x) => x.localID !== localID));
  const clear = () => setItems([]);
  const readyIDs = items.flatMap((i) => (i.state === "done" && i.fileID ? [i.fileID] : []));
  return {
    items,
    overflow,
    add,
    remove,
    clear,
    readyIDs,
    uploading: items.some((i) => i.state === "uploading"),
    failed: items.some((i) => i.state === "error"),
  };
}

function UploadPicker({
  label,
  uploads,
  config,
  maxFiles,
  error,
  onChange,
}: {
  label: string;
  uploads: ReturnType<typeof useUploads>;
  config: MediaOrderConfig;
  maxFiles: number;
  error?: string;
  onChange?: () => void;
}) {
  const { items } = uploads;
  return (
    <div className="media-orders__field">
      <span>{label}</span>
      <input
        type="file"
        accept={config.inputContentTypes.join(",")}
        multiple
        disabled={items.length >= maxFiles}
        aria-label={label}
        onChange={(e) => {
          onChange?.();
          void uploads.add(e.target.files);
          e.target.value = "";
        }}
      />
      {maxFiles <= 0 && (
        <small className="media-orders__warn">
          Đơn đã đủ số ảnh tối đa nên không thể thêm ảnh. Bạn vẫn có thể gửi câu trả lời bằng chữ.
        </small>
      )}
      {error && <small className="media-orders__error">{error}</small>}
      {uploads.overflow && <small className="media-orders__error">{uploads.overflow}</small>}
      <ul className="media-orders__files">
        {items.map((i) => (
          <li key={i.localID}>
            <span>
              {i.name}
              {" · "}
              {i.state === "uploading" && "Đang tải lên…"}
              {i.state === "done" && "Đã tải lên"}
              {i.state === "error" && <span className="media-orders__error">{i.error}</span>}
            </span>
            {i.warnings.map((w) => (
              <small key={w} className="media-orders__warn">
                {w}
              </small>
            ))}
            <button
              type="button"
              className="studio-secondary-button"
              onClick={() => {
                onChange?.();
                uploads.remove(i.localID);
              }}
            >
              {i.state === "error" ? "Bỏ ảnh lỗi" : "Bỏ ảnh"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="media-orders__field">
      <span>{label}</span>
      {children}
      {error && <small className="media-orders__error">{error}</small>}
    </label>
  );
}

// Dropdown từ danh sách mã/nhãn. `optional` thêm dòng trống "Không chọn" (trường không bắt buộc).
function ChoiceField({
  label,
  value,
  options,
  onChange,
  error,
  optional,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  error?: string;
  optional?: boolean;
}) {
  return (
    <Field label={optional ? `${label} (không bắt buộc)` : label} error={error}>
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
function ChipsField({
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
    <fieldset className="media-orders__field">
      <legend>{label} (không bắt buộc)</legend>
      {options.map((o) => (
        <label key={o.code} style={{ display: "inline-flex", gap: 6, marginRight: 14 }}>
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

function OrderFormView({
  type,
  tenantID,
  config,
  balances,
  onCreated,
}: {
  type: OrderType;
  tenantID: string;
  config: MediaOrderConfig;
  balances: UnitBalances;
  onCreated: (order: MediaOrder) => void;
}) {
  const [form, setForm] = useState<OrderForm>(() => emptyForm(type));
  const [quantity, setQuantity] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [ratioOther, setRatioOther] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const keyRef = useRef<{ key: string; body: string } | null>(null);
  const maxFiles = type === "photo" ? config.maxPhotoInputs : config.maxVideoInputs;
  const uploads = useUploads(tenantID, config, maxFiles);
  const maxQty = type === "photo" ? config.maxPhotoQuantity : config.maxVideoQuantity;
  const units = unitsFor(type, quantity);
  const have = type === "photo" ? balances.photo : balances.video;
  const setValue = (k: keyof OrderForm) => (value: string) => {
    setConfirming(false);
    setForm((f) => ({ ...f, [k]: value }));
  };
  const setList = (k: keyof OrderForm) => (value: string[]) => {
    setConfirming(false);
    setForm((f) => ({ ...f, [k]: value }));
  };
  const set = (k: keyof OrderForm) => (e: { target: { value: string } }) =>
    setValue(k)(e.target.value);

  function review(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (uploads.uploading) {
      setNotice({ tone: "danger", text: "Ảnh đang được tải lên. Hãy đợi một chút rồi thử lại." });
      return;
    }
    if (uploads.failed) {
      setConfirming(false);
      setNotice({
        tone: "danger",
        text: "Có ảnh chưa tải lên được. Hãy bấm “Bỏ ảnh lỗi” rồi tải lại ảnh đó, hoặc bỏ ảnh lỗi nếu không cần. Đơn sẽ không được gửi khi còn ảnh lỗi.",
      });
      return;
    }
    const found = validateOrder(type, form, quantity, uploads.readyIDs.length, config);
    setErrors(found);
    setNotice(null);
    setConfirming(Object.keys(found).length === 0);
  }

  async function confirm() {
    if (busy) return;
    const body = buildCreateBody(type, form, quantity, uploads.readyIDs);
    // A retry of the same body reuses the key, so a dropped answer never charges twice.
    keyRef.current = reuseKey(
      keyRef.current,
      JSON.stringify(body),
      () => `web-${crypto.randomUUID()}`,
    );
    setBusy(true);
    setNotice(null);
    try {
      const order = await api.createMediaOrder(tenantID, body, keyRef.current.key);
      keyRef.current = null;
      setForm(emptyForm(type));
      uploads.clear();
      setQuantity(1);
      setConfirming(false);
      onCreated(order);
    } catch (error) {
      const e = orderErrorText(error);
      setNotice({ tone: "danger", text: e.text, buyPlan: e.buyPlan });
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="media-orders__form" onSubmit={review} noValidate>
      <p className="media-orders__lead">
        {type === "photo"
          ? "Đội ngũ LIVENTO làm ảnh sản phẩm theo yêu cầu của bạn. Mỗi ảnh trừ 1 lượt ảnh."
          : "Đội ngũ LIVENTO làm video sản phẩm theo yêu cầu của bạn. Mỗi video trừ 1 lượt video."}
      </p>
      <fieldset className="media-orders__group">
        <legend>1. Sản phẩm</legend>
        <Field label="Tên sản phẩm" error={errors.product_name}>
          <input
            type="text"
            value={form.product_name}
            maxLength={200}
            onChange={set("product_name")}
          />
        </Field>
        <ChoiceField
          label="Ngành hàng"
          value={form.product_type}
          options={CATEGORIES.map((c) => ({ code: c, label: c }))}
          onChange={setValue("product_type")}
          error={errors.product_type}
        />
        <Field
          label="Điểm bán chính (ví dụ: nhỏ gọn, sạc USB-C, bảo hành 6 tháng)"
          error={errors.selling_points}
        >
          <textarea
            rows={2}
            value={form.selling_points}
            maxLength={500}
            onChange={set("selling_points")}
          />
        </Field>
        <Field
          label="Màu sắc và chất liệu thật (ví dụ: nhựa Tritan màu kem)"
          error={errors.colors_materials}
        >
          <input
            type="text"
            value={form.colors_materials}
            maxLength={300}
            onChange={set("colors_materials")}
          />
        </Field>
      </fieldset>

      <fieldset className="media-orders__group">
        <legend>2. Dùng để làm gì</legend>
        <ChoiceField
          label="Dùng đăng ở đâu"
          value={form.purpose}
          options={PURPOSES}
          onChange={setValue("purpose")}
        />
        {type === "photo" ? (
          <>
            <ChoiceField
              label="Loại ảnh cần"
              value={form.image_role}
              options={IMAGE_ROLES}
              onChange={setValue("image_role")}
            />
            <ChipsField
              label="Các góc ảnh sản phẩm bạn đã tải lên"
              value={form.input_angles}
              options={INPUT_ANGLES}
              onChange={setList("input_angles")}
            />
          </>
        ) : (
          <>
            <Field label="Thông điệp chính của video" error={errors.key_message}>
              <textarea
                rows={2}
                value={form.key_message}
                maxLength={500}
                onChange={set("key_message")}
              />
            </Field>
            <ChoiceField
              label="Độ dài video"
              value={form.duration_seconds}
              options={DURATIONS}
              onChange={setValue("duration_seconds")}
            />
          </>
        )}
        <Field label="Tỉ lệ khung" error={errors.aspect_ratio}>
          <select
            value={
              ratioOther || !(ASPECT_RATIO_PRESETS as readonly string[]).includes(form.aspect_ratio)
                ? "other"
                : form.aspect_ratio
            }
            onChange={(e) => {
              const value = e.target.value;
              setConfirming(false);
              setRatioOther(value === "other");
              if (value !== "other") setForm((f) => ({ ...f, aspect_ratio: value }));
            }}
          >
            {ASPECT_RATIO_PRESETS.map((ratio) => (
              <option key={ratio} value={ratio}>
                {ratio}
              </option>
            ))}
            <option value="other">Khác</option>
          </select>
        </Field>
        {(ratioOther ||
          !(ASPECT_RATIO_PRESETS as readonly string[]).includes(form.aspect_ratio)) && (
          <Field label="Nhập tỉ lệ khác (ví dụ 2:3)">
            <input
              type="text"
              value={form.aspect_ratio}
              maxLength={5}
              onChange={set("aspect_ratio")}
            />
          </Field>
        )}
      </fieldset>

      <fieldset className="media-orders__group">
        <legend>3. Bối cảnh và phong cách (không bắt buộc)</legend>
        <ChoiceField
          label="Nền, bối cảnh"
          value={form.background}
          options={BACKGROUNDS}
          onChange={setValue("background")}
          optional
        />
        <ChoiceField
          label="Ánh sáng"
          value={form.lighting}
          options={LIGHTINGS}
          onChange={setValue("lighting")}
          optional
        />
        <ChoiceField
          label="Tông màu"
          value={form.tone}
          options={TONES}
          onChange={setValue("tone")}
          optional
        />
        <ChoiceField
          label="Người mẫu"
          value={form.model_type}
          options={MODEL_TYPES}
          onChange={setValue("model_type")}
          optional
        />
        {type === "video" && (
          <>
            <ChoiceField
              label="Nhịp video"
              value={form.pace}
              options={PACES}
              onChange={setValue("pace")}
              optional
            />
            <Field label="Cảnh mở đầu (không bắt buộc)">
              <input
                type="text"
                value={form.opening_scene}
                maxLength={300}
                onChange={set("opening_scene")}
              />
            </Field>
          </>
        )}
        <Field label="Mô tả phong cách mong muốn (không bắt buộc)">
          <textarea
            rows={2}
            value={form.style_notes}
            maxLength={2000}
            onChange={set("style_notes")}
          />
        </Field>
        <Field
          label="Đường dẫn ảnh hoặc video mẫu tham khảo (không bắt buộc)"
          error={errors.reference_url}
        >
          <input
            type="url"
            value={form.reference_url}
            maxLength={500}
            onChange={set("reference_url")}
          />
        </Field>
      </fieldset>

      {type === "video" && (
        <fieldset className="media-orders__group">
          <legend>4. Âm thanh và lời thoại (không bắt buộc)</legend>
          <ChoiceField
            label="Nhạc nền"
            value={form.music}
            options={MUSICS}
            onChange={setValue("music")}
            optional
          />
          <ChoiceField
            label="Giọng đọc"
            value={form.voice}
            options={VOICES}
            onChange={setValue("voice")}
            optional
          />
          <ChoiceField
            label="Phụ đề"
            value={form.subtitles}
            options={SUBTITLES}
            onChange={setValue("subtitles")}
            optional
          />
          <Field label="Lời đọc hoặc chữ trên video (không bắt buộc)">
            <textarea
              rows={3}
              value={form.voiceover_or_text}
              maxLength={2000}
              onChange={set("voiceover_or_text")}
            />
          </Field>
          <Field label="Lời kêu gọi hành động ở cuối (không bắt buộc)">
            <input type="text" value={form.cta} maxLength={200} onChange={set("cta")} />
          </Field>
        </fieldset>
      )}

      <fieldset className="media-orders__group">
        <legend>
          {type === "video" ? "5" : "4"}. Chữ, logo và điều không được làm (không bắt buộc)
        </legend>
        <Field label="Chữ cần chèn lên hình, ghi đúng từng chữ (để trống nếu không chèn)">
          <input
            type="text"
            value={form.overlay_text}
            maxLength={300}
            onChange={set("overlay_text")}
          />
        </Field>
        {form.overlay_text.trim() && (
          <ChoiceField
            label="Vị trí chữ"
            value={form.overlay_position}
            options={OVERLAY_POSITIONS}
            onChange={setValue("overlay_position")}
            optional
          />
        )}
        <ChoiceField
          label="Logo"
          value={form.logo_mode}
          options={LOGO_MODES}
          onChange={setValue("logo_mode")}
          optional
        />
        <Field label="Chữ, logo, chi tiết phải giữ nguyên (không bắt buộc)">
          <textarea
            rows={2}
            value={form.must_keep_notes}
            maxLength={2000}
            onChange={set("must_keep_notes")}
          />
        </Field>
        <ChipsField
          label="Điều không được làm"
          value={form.avoid_options}
          options={AVOID_OPTIONS}
          onChange={setList("avoid_options")}
        />
        <Field label="Điều cần tránh khác (không bắt buộc)">
          <textarea
            rows={2}
            value={form.must_avoid_notes}
            maxLength={2000}
            onChange={set("must_avoid_notes")}
          />
        </Field>
      </fieldset>
      <Field
        label={`Số ${type === "photo" ? "ảnh" : "video"} cần làm (1 đến ${maxQty})`}
        error={errors.quantity}
      >
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={maxQty}
          value={quantity}
          onChange={(e) => {
            setConfirming(false);
            setQuantity(Number(e.target.value));
          }}
        />
      </Field>
      <UploadPicker
        label={`Ảnh sản phẩm của bạn (JPG, PNG, WebP, tối đa ${maxFiles} ảnh)`}
        uploads={uploads}
        config={config}
        maxFiles={maxFiles}
        error={errors.files}
        onChange={() => setConfirming(false)}
      />

      <section className="media-orders__cost" aria-live="polite">
        <strong>
          Đơn này sẽ trừ {units} {unitLabel(type)}
        </strong>
        <span>
          {have === null
            ? `Số ${unitLabel(type)} còn lại: —`
            : `Bạn đang có ${have} ${unitLabel(type)}.`}
          {have !== null && units > have ? " Chưa đủ lượt cho đơn này." : ""}
        </span>
        {have !== null && units > have && (
          <a href={BUY_PLAN_HREF}>Mua thêm gói có {unitLabel(type)}</a>
        )}
        <span>{deliveryText(type, quantity)}</span>
      </section>

      <NoticeLine notice={notice} />
      {confirming ? (
        <div className="media-orders__confirm" role="group" aria-label="Xác nhận đặt đơn">
          <p>
            Xác nhận đặt {quantity} {type === "photo" ? "ảnh" : "video"}? Hệ thống sẽ trừ {units}{" "}
            {unitLabel(type)} ngay khi đặt. Bạn chỉ hủy và nhận lại lượt được khi đội ngũ chưa nhận
            làm.
          </p>
          <button
            type="button"
            className="studio-primary-button"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy ? "Đang gửi đơn…" : "Xác nhận đặt đơn"}
          </button>
          <button
            type="button"
            className="studio-secondary-button"
            disabled={busy}
            onClick={() => setConfirming(false)}
          >
            Sửa lại
          </button>
        </div>
      ) : (
        <button type="submit" className="studio-primary-button" disabled={busy}>
          Xem lại và đặt đơn
        </button>
      )}
    </form>
  );
}

function FixForm({
  tenantID,
  order,
  onDone,
}: {
  tenantID: string;
  order: MediaOrder;
  onDone: (o: MediaOrder) => void;
}) {
  const results = order.files.filter((f) => f.role === "result" && f.status === "ready");
  const [reason, setReason] = useState("");
  const [fileIDs, setFileIDs] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = validateFix({ reason, fileIDs, note });
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      onDone(
        await api.requestMediaOrderFix(tenantID, order.id, {
          reason,
          file_ids: fileIDs,
          ...(note.trim() ? { note: note.trim() } : {}),
        }),
      );
    } catch (error) {
      setNotice({ tone: "danger", text: orderErrorText(error).text });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="media-orders__form" onSubmit={(e) => void submit(e)} noValidate>
      <p>{FIX_RULE_TEXT}</p>
      <fieldset className="media-orders__fieldset">
        <legend>Lý do</legend>
        {FIX_REASONS.map((r) => (
          <label key={r.code} className="media-orders__choice">
            <input
              type="radio"
              name="fix-reason"
              checked={reason === r.code}
              onChange={() => setReason(r.code)}
            />
            <span>{r.label}</span>
          </label>
        ))}
        {errors.reason && <small className="media-orders__error">{errors.reason}</small>}
      </fieldset>
      <fieldset className="media-orders__fieldset">
        <legend>
          {order.order_type === "photo"
            ? "Ảnh bị lỗi (nếu chỉ một vài ảnh)"
            : "Video bị lỗi (nếu chỉ một vài video)"}
        </legend>
        {results.map((f) => (
          <label key={f.id} className="media-orders__choice">
            <input
              type="checkbox"
              checked={fileIDs.includes(f.id)}
              onChange={(e) =>
                setFileIDs((v) => (e.target.checked ? [...v, f.id] : v.filter((x) => x !== f.id)))
              }
            />
            <span>{f.file_name}</span>
          </label>
        ))}
        {errors.files && <small className="media-orders__error">{errors.files}</small>}
      </fieldset>
      <Field label="Mô tả lỗi (không bắt buộc, nên có)" error={errors.note}>
        <textarea
          rows={3}
          value={note}
          maxLength={2000}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <NoticeLine notice={notice} />
      <button type="submit" className="studio-primary-button" disabled={busy}>
        {busy ? "Đang gửi…" : "Gửi yêu cầu sửa lỗi"}
      </button>
    </form>
  );
}

function OrderDetail({
  tenantID,
  initial,
  config,
  onChanged,
  onBack,
}: {
  tenantID: string;
  config: MediaOrderConfig;
  initial: MediaOrder;
  onChanged: () => void;
  onBack: () => void;
}) {
  const [order, setOrder] = useState(initial);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState("");
  const [fixing, setFixing] = useState(false);
  const [link, setLink] = useState<{ url: string; name: string } | null>(null);
  const replyLimit = order.order_type === "photo" ? config.maxPhotoInputs : config.maxVideoInputs;
  const replyRoom = Math.max(0, replyLimit - order.files.filter((f) => f.role === "input").length);
  const replyUploads = useUploads(tenantID, config, replyRoom);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    const c = new AbortController();
    api
      .getMediaOrder(tenantID, initial.id, c.signal)
      .then((o) => !c.signal.aborted && setOrder(o))
      .catch((error: unknown) => {
        if (!c.signal.aborted) setNotice({ tone: "danger", text: orderErrorText(error).text });
      });
    return () => c.abort();
  }, [tenantID, initial.id]);

  // Resolves true only when the API confirmed the action, so callers clear input only on success.
  async function act(work: () => Promise<MediaOrder>, okText: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setNotice(null);
    try {
      setOrder(await work());
      setNotice({ tone: "good", text: okText });
      onChanged();
      return true;
    } catch (error) {
      setNotice({ tone: "danger", text: orderErrorText(error).text });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function download(fileID: string) {
    setLink(null);
    // Open the tab inside the click, before awaiting the API, so popup blockers allow it.
    const tab = window.open("about:blank", "_blank");
    try {
      const d = await api.mediaOrderDownloadURL(tenantID, order.id, fileID);
      if (tab) {
        tab.opener = null;
        tab.location.href = d.url;
      } else setLink({ url: d.url, name: d.file_name });
    } catch (error) {
      tab?.close();
      setNotice({ tone: "danger", text: orderErrorText(error).text });
    }
  }

  const results = order.files.filter((f) => f.role === "result");
  const inputs = order.files.filter((f) => f.role === "input");
  const fix = fixAvailability(order, now);

  return (
    <article className="media-orders__detail">
      <button type="button" className="studio-secondary-button" onClick={onBack}>
        Quay lại danh sách
      </button>
      <h3>
        Đơn {order.code} · {typeLabel(order.order_type)} ·{" "}
        <span className={`media-orders__status is-${order.status}`}>
          {statusLabel(order.status)}
        </span>
      </h3>
      <p>{orderStatusNote(order)}</p>
      <p>
        Số lượng {order.quantity}. Đã trừ {order.units_charged} {unitLabel(order.unit_kind)}. Đặt
        lúc {fmt(order.created_at)}.
      </p>
      <p>{deliveryText(order.order_type, order.quantity)}</p>
      <NoticeLine notice={notice} />
      {link && (
        <p role="status">
          Trình duyệt đã chặn cửa sổ tải về.{" "}
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            Bấm vào đây để tải {link.name}
          </a>
        </p>
      )}

      {order.info_request && (
        <section className="media-orders__box">
          <strong>Đội ngũ cần bạn bổ sung</strong>
          <p>{order.info_request}</p>
          {canReply(order) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!reply.trim())
                  return setNotice({ tone: "danger", text: "Hãy nhập nội dung trả lời." });
                if (hasControlChars(reply))
                  return setNotice({ tone: "danger", text: CONTROL_CHARS_TEXT });
                if (replyUploads.uploading)
                  return setNotice({
                    tone: "danger",
                    text: "Ảnh đang được tải lên. Hãy đợi một chút.",
                  });
                if (replyUploads.failed)
                  return setNotice({
                    tone: "danger",
                    text: "Có ảnh chưa tải lên được. Hãy bỏ ảnh lỗi rồi tải lại, hoặc bỏ ảnh đó.",
                  });
                void act(
                  () =>
                    api.replyMediaOrder(tenantID, order.id, reply.trim(), replyUploads.readyIDs),
                  "Đã gửi câu trả lời. Đơn đã vào lại hàng đợi.",
                ).then((ok) => {
                  if (!ok) return;
                  setReply("");
                  replyUploads.clear();
                });
              }}
            >
              <textarea
                rows={3}
                value={reply}
                maxLength={2000}
                aria-label="Câu trả lời"
                onChange={(e) => setReply(e.target.value)}
              />
              <UploadPicker
                label="Ảnh bổ sung (không bắt buộc)"
                uploads={replyUploads}
                config={config}
                maxFiles={replyRoom}
              />
              <button type="submit" className="studio-primary-button" disabled={busy}>
                Gửi câu trả lời
              </button>
            </form>
          )}
        </section>
      )}

      {order.delivery_note && <p>Ghi chú giao hàng: {order.delivery_note}</p>}

      {canDownloadResults(order) && results.length > 0 && (
        <section className="media-orders__box">
          <strong>Kết quả</strong>
          {order.files_expire_at && <small>File được lưu đến {fmt(order.files_expire_at)}.</small>}
          <ul className="media-orders__files">
            {results.map((f) => (
              <li key={f.id}>
                <span>{f.file_name}</span>
                <button
                  type="button"
                  className="studio-secondary-button"
                  disabled={f.status !== "ready"}
                  onClick={() => void download(f.id)}
                >
                  {f.status === "ready" ? "Tải về" : "Đã hết hạn lưu"}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {order.fix_request && (
        <section className="media-orders__box">
          <strong>Yêu cầu sửa lỗi: {fixReasonLabel(order.fix_request.reason)}</strong>
          <p>{fixStateText(order, now)}</p>
        </section>
      )}
      {!order.fix_request && order.status === "delivered" && (
        <section className="media-orders__box">
          <strong>Sửa lỗi</strong>
          <p>{fixStateText(order, now)}</p>
          {fix.ok && !fixing && (
            <button
              type="button"
              className="studio-secondary-button"
              onClick={() => setFixing(true)}
            >
              Yêu cầu sửa lỗi
            </button>
          )}
          {fix.ok && fixing && (
            <FixForm
              tenantID={tenantID}
              order={order}
              onDone={(o) => {
                setOrder(o);
                setFixing(false);
                setNotice({ tone: "good", text: "Đã gửi yêu cầu sửa lỗi." });
                onChanged();
              }}
            />
          )}
        </section>
      )}

      {canCancel(order) && (
        <button
          type="button"
          className="studio-secondary-button"
          disabled={busy}
          onClick={() =>
            void act(
              () => api.cancelMediaOrder(tenantID, order.id),
              "Đã hủy đơn. Lượt đang được hoàn lại vào ví.",
            )
          }
        >
          Hủy đơn và nhận lại lượt
        </button>
      )}

      {inputs.length > 0 && (
        <details>
          <summary>Ảnh bạn đã gửi ({inputs.length})</summary>
          <ul className="media-orders__files">
            {inputs.map((f) => (
              <li key={f.id}>{f.file_name}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}

function OrdersView({
  tenantID,
  config,
  refreshKey,
  focusID,
  onChanged,
}: {
  tenantID: string;
  config: MediaOrderConfig;
  refreshKey: number;
  focusID: string;
  onChanged: () => void;
}) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; text: string }
    | { status: "ready"; orders: MediaOrder[]; hasMore: boolean }
  >({ status: "loading" });
  const [open, setOpen] = useState<MediaOrder | null>(null);
  const [reload, setReload] = useState(0);
  const [more, setMore] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    setState({ status: "loading" });
    api
      .listMediaOrders(tenantID, 0, c.signal)
      .then((r) => {
        if (c.signal.aborted) return;
        setState({ status: "ready", ...r });
        if (focusID) setOpen((cur) => cur ?? r.orders.find((o) => o.id === focusID) ?? null);
      })
      .catch((error: unknown) => {
        if (!c.signal.aborted) setState({ status: "error", text: orderErrorText(error).text });
      });
    return () => c.abort();
  }, [tenantID, refreshKey, reload, focusID]);

  async function loadMore() {
    if (state.status !== "ready" || more) return;
    setMore(true);
    try {
      const r = await api.listMediaOrders(tenantID, state.orders.length);
      setState({ status: "ready", orders: [...state.orders, ...r.orders], hasMore: r.hasMore });
    } catch {
      /* keep what is shown; the button stays for another try */
    } finally {
      setMore(false);
    }
  }

  if (open)
    return (
      <OrderDetail
        key={open.id}
        tenantID={tenantID}
        config={config}
        initial={open}
        onBack={() => setOpen(null)}
        onChanged={() => {
          onChanged();
          setReload((n) => n + 1);
        }}
      />
    );
  if (state.status === "loading") return <p role="status">Đang tải danh sách đơn…</p>;
  if (state.status === "error")
    return (
      <div role="alert">
        <p>{state.text}</p>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => setReload((n) => n + 1)}
        >
          Thử lại
        </button>
      </div>
    );
  if (state.orders.length === 0)
    return <p>Bạn chưa có đơn ảnh hoặc video nào. Chọn “Đặt ảnh” hoặc “Đặt video” để bắt đầu.</p>;
  return (
    <div>
      <ul className="media-orders__list">
        {state.orders.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => setOpen(o)}>
              <strong>
                {o.code} · {typeLabel(o.order_type)} × {o.quantity}
              </strong>
              <span className={`media-orders__status is-${o.status}`}>{statusLabel(o.status)}</span>
              <small>
                Trừ {o.units_charged} {unitLabel(o.unit_kind)} · {fmt(o.created_at)}
              </small>
            </button>
          </li>
        ))}
      </ul>
      {state.hasMore && (
        <button
          type="button"
          className="studio-secondary-button"
          disabled={more}
          onClick={() => void loadMore()}
        >
          Xem thêm
        </button>
      )}
    </div>
  );
}

// Frame and position only: the sample images and the legal wording are filled in later by the team.
function InfoView({ config }: { config: MediaOrderConfig }) {
  return (
    <div className="media-orders__info">
      <section aria-labelledby="mo-samples">
        <h3 id="mo-samples">Ảnh và video mẫu</h3>
        <div className="media-orders__samples">
          <div className="media-orders__placeholder" data-slot="photo-samples">
            <strong>Ảnh mẫu</strong>
            <p>{SAMPLES_PLACEHOLDER}</p>
          </div>
          <div className="media-orders__placeholder" data-slot="video-samples">
            <strong>Video mẫu</strong>
            <p>{SAMPLES_PLACEHOLDER}</p>
          </div>
        </div>
      </section>
      <section aria-labelledby="mo-terms">
        <h3 id="mo-terms">Điều khoản đặt ảnh và video</h3>
        <ul>
          <li>
            Ảnh đến 10 ảnh: giao trong 24 giờ làm việc. Từ 11 ảnh trở lên: 48 giờ làm việc (mỗi đơn
            tối đa {config.maxPhotoQuantity} ảnh).
          </li>
          <li>
            Video 1 đến 2 video: giao trong 48 giờ làm việc. Từ 3 video trở lên: 72 giờ làm việc
            (mỗi đơn tối đa {config.maxVideoQuantity} video).
          </li>
          <li>Thời gian giao hàng được tính lại từ lúc bạn gửi bổ sung.</li>
          <li>
            Mỗi đơn được sửa lỗi 1 lần trong vòng {config.fixWindowDays} ngày kể từ khi giao, với
            lỗi khách quan, không trừ thêm lượt.
          </li>
          <li>File kết quả được lưu {config.retentionDays} ngày kể từ khi giao.</li>
          <li>Ảnh dùng lượt ảnh, video dùng lượt video. Hai loại lượt không đổi cho nhau.</li>
        </ul>
        <div className="media-orders__placeholder" data-slot="terms">
          <p>{TERMS_PLACEHOLDER}</p>
        </div>
      </section>
    </div>
  );
}

export function MediaOrdersPanel({
  tenantID,
  config,
}: {
  tenantID: string;
  config: MediaOrderConfig;
}) {
  const [tab, setTab] = useState<Tab>("photo");
  const [balances, setBalances] = useState<UnitBalances>({ photo: null, video: null });
  const [refreshKey, setRefreshKey] = useState(0);
  const [created, setCreated] = useState<{ id: string; code: string } | null>(null);

  const loadBalances = useCallback(() => {
    void api.getUnitBalances(tenantID).then((raw) => setBalances(parseBalances(raw)));
  }, [tenantID]);
  useEffect(() => {
    if (config.enabled) loadBalances();
  }, [config.enabled, loadBalances]);

  if (!config.enabled)
    return (
      <section className="studio-content-summary" role="status">
        <strong>Tính năng đặt ảnh và video chưa mở</strong>
        <p>Chúng tôi sẽ thông báo khi bạn có thể đặt ảnh và video làm thủ công.</p>
      </section>
    );

  const tabs: Array<[Tab, string]> = [
    ["photo", "Đặt ảnh"],
    ["video", "Đặt video"],
    ["orders", "Đơn của tôi"],
    ["info", "Ảnh mẫu và điều khoản"],
  ];

  return (
    <div className="media-orders">
      <p className="media-orders__balances" aria-live="polite">
        Lượt ảnh còn lại: <strong>{balances.photo ?? "—"}</strong> · Lượt video còn lại:{" "}
        <strong>{balances.video ?? "—"}</strong>
      </p>
      <div role="tablist" aria-label="Đặt ảnh và video" className="media-orders__tabs">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? "is-active" : undefined}
            onClick={() => {
              setTab(key);
              setCreated(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {created && tab === "orders" && (
          <p className="media-orders__notice is-good" role="status">
            Đã đặt đơn {created.code}. Hệ thống đã trừ lượt và đội ngũ sẽ bắt đầu làm sớm.
          </p>
        )}
        {(tab === "photo" || tab === "video") && (
          <OrderFormView
            key={tab}
            type={tab}
            tenantID={tenantID}
            config={config}
            balances={balances}
            onCreated={(o) => {
              setCreated({ id: o.id, code: o.code });
              setRefreshKey((n) => n + 1);
              loadBalances();
              setTab("orders");
            }}
          />
        )}
        {tab === "orders" && (
          <OrdersView
            tenantID={tenantID}
            config={config}
            refreshKey={refreshKey}
            focusID={created?.id ?? ""}
            onChanged={loadBalances}
          />
        )}
        {tab === "info" && <InfoView config={config} />}
      </div>
    </div>
  );
}
