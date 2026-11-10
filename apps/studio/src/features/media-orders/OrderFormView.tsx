import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../../api";
import {
  AUDIO_MODES,
  AVOID_OPTIONS_UI,
  CATEGORIES,
  CTA_TYPES,
  IMAGE_ROLES_UI,
  MIX_KINDS,
  MUSICS_UI,
  OPENING_STYLES,
  OVERLAY_POSITIONS,
  PACES,
  PLACEMENTS,
  PRESENTATION_TYPES,
  PURPOSES,
  SCRIPT_MODES,
  STYLE_PRESETS,
  SUBTITLES,
  VIDEO_TYPES,
  VOICES_UI,
  type Option,
} from "./briefOptions";
import {
  ACCEPT,
  ChipsField,
  ChoiceCards,
  ChoiceField,
  Field,
  MIN_SIDE_HINT,
  NoticeLine,
  StepBar,
  Stepper,
  UploadPicker,
  useUploads,
  type Notice,
} from "./formParts";
import {
  ASPECT_RATIO_PRESETS,
  BUY_PLAN_HREF,
  MAX_REFERENCE_IMAGES,
  MUSIC_NOTE,
  QUANTITY_NOTE,
  RIGHTS_TEXT,
  UPDATING_TEXT,
  RISK_WARNING_TEXT,
  onlyServerOptions,
  applyPlacement,
  applyPurpose,
  buildCreateBody,
  deliveryText,
  emptyForm,
  evenSplit,
  hasAudioMusic,
  hasVoice,
  isFashion,
  mixTotal,
  orderErrorText,
  placementsFor,
  presentationOptions,
  reuseKey,
  riskFlags,
  showCtaText,
  showCustomScript,
  showMix,
  showPlacement,
  showRetouchSkin,
  softWarnings,
  stepOfField,
  stylePresetOf,
  unitLabel,
  unitsFor,
  validateOrder,
  type MediaOrder,
  type MediaOrderConfig,
  type MixKind,
  type OrderFiles,
  type OrderForm,
  type OrderType,
  type UnitBalances,
} from "./model";

const STEPS = ["Sản phẩm", "Yêu cầu sáng tạo", "Xem lại và xác nhận"];

const label = (list: Option[], code: string) => list.find((o) => o.code === code)?.label ?? code;

export function OrderFormView({
  type,
  tenantID,
  config,
  balances,
  draft,
  onCreated,
  onReview,
}: {
  type: OrderType;
  tenantID: string;
  config: MediaOrderConfig;
  balances: UnitBalances;
  // Nhân bản đơn: brief copy từ đơn cũ, không có file.
  draft?: { form: OrderForm; quantity: number } | null;
  onCreated: (order: MediaOrder) => void;
  onReview?: () => void; // reached step 3: refresh the wallet
}) {
  const [form, setForm] = useState<OrderForm>(() => draft?.form ?? emptyForm(type));
  const [quantity, setQuantity] = useState(draft?.quantity ?? 1);
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const keyRef = useRef<{ key: string; body: string } | null>(null);
  const top = useRef<HTMLFormElement>(null);
  const maxFiles = type === "photo" ? config.maxPhotoInputs : config.maxVideoInputs;
  const maxQty = type === "photo" ? config.maxPhotoQuantity : config.maxVideoQuantity;
  const product = useUploads(tenantID, config, maxFiles, "product");
  const reference = useUploads(tenantID, config, MAX_REFERENCE_IMAGES, "reference");
  const logo = useUploads(tenantID, config, 1, "logo");
  const refVideo = useUploads(tenantID, config, 1, "reference_video");
  const all = [product, reference, logo, refVideo];

  useEffect(() => {
    if (step > 1) top.current?.scrollIntoView?.({ block: "start" });
    if (step === 3) onReview?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  if (config.formVersion !== 2)
    return (
      <p className="media-orders__box" role="status">
        {UPDATING_TEXT}
      </p>
    );

  const primary = product.readyIDs.includes(form.primary_file_id) ? form.primary_file_id : "";
  const eff: OrderForm = { ...form, primary_file_id: primary };
  const files: OrderFiles = {
    product: product.readyIDs,
    reference: reference.readyIDs,
    logo: logo.readyIDs[0] ?? "",
    referenceVideo: refVideo.readyIDs[0] ?? "",
    minInputSidePx: product.minSide,
  };
  const units = unitsFor(type, quantity, config);
  const have = type === "photo" ? balances.photo : balances.video;
  const lacking = have !== null && units > have;
  const flags = riskFlags(type, eff, files, config);
  const warnings = softWarnings(type, eff);
  const placements = placementsFor(config, type, form.purpose);
  const noun = type === "photo" ? "ảnh" : "video";

  const patch = (p: Partial<OrderForm>) => {
    setErrors({});
    setForm((f) => ({ ...f, ...p }));
  };
  const set = (k: keyof OrderForm) => (e: { target: { value: string } }) =>
    patch({ [k]: e.target.value } as Partial<OrderForm>);
  const setQty = (n: number) => {
    setQuantity(n);
    if (showMix(type, form)) patch({ mix: evenSplit(n) });
  };
  const setMix = (kind: MixKind, n: number) => patch({ mix: { ...form.mix, [kind]: n } });

  function go(n: number) {
    setNotice(null);
    setStep(n);
  }

  function blocked(slots: Array<(typeof all)[number]>): boolean {
    if (slots.some((u) => u.uploading)) {
      setNotice({ tone: "danger", text: "File đang được tải lên. Hãy đợi một chút rồi thử lại." });
      return true;
    }
    if (slots.some((u) => u.failed)) {
      setNotice({
        tone: "danger",
        text: "Có file chưa tải lên được. Hãy bấm “Bỏ file lỗi” rồi tải lại, hoặc bỏ file đó nếu không cần. Đơn sẽ không được gửi khi còn file lỗi.",
      });
      return true;
    }
    return false;
  }

  function next(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (blocked(step === 1 ? [product] : all)) return;
    const found = validateOrder(
      type,
      eff,
      quantity,
      {
        fileCount: product.readyIDs.length,
        files,
        rightsConfirmed: step === 3 ? rights : undefined,
      },
      config,
    );
    const mine = Object.fromEntries(Object.entries(found).filter(([k]) => stepOfField(k) <= step));
    setErrors(mine);
    setNotice(null);
    if (Object.keys(mine).length) {
      const first = Math.min(...Object.keys(mine).map(stepOfField));
      if (first < step) setStep(first);
      // Keyboard and screen-reader users land on the first field with a problem.
      setTimeout(() => {
        const msg = top.current?.querySelector(".media-orders__error");
        const el = msg?.parentElement?.querySelector<HTMLElement>(
          "input, select, textarea, button",
        );
        el?.focus();
      }, 0);
      return;
    }
    if (step < 3) setStep(step + 1);
    else void confirm();
  }

  async function confirm() {
    const body = buildCreateBody(type, eff, quantity, files, config);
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
      all.forEach((u) => u.clear());
      setQuantity(1);
      setRights(false);
      setStep(1);
      onCreated(order);
    } catch (error) {
      const e = orderErrorText(error);
      setNotice({ tone: "danger", text: e.text, buyPlan: e.buyPlan });
    } finally {
      setBusy(false);
    }
  }

  const ratioIsPreset = (ASPECT_RATIO_PRESETS as readonly string[]).includes(form.aspect_ratio);
  const styleValue = stylePresetOf(type, eff);

  const stepOne = (
    <section className="media-orders__group" hidden={step !== 1} aria-label={STEPS[0]}>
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
        options={(config.categories.length ? config.categories : CATEGORIES).map((c) => ({
          code: c,
          label: c,
        }))}
        onChange={(v) => {
          // Đổi ngành: bỏ cách thể hiện không còn hợp lệ (ba kiểu riêng của thời trang).
          const keep = presentationOptions(v, config).some(
            (p) => p.code === form.presentation_type,
          );
          patch({ product_type: v, presentation_type: keep ? form.presentation_type : "" });
        }}
        error={errors.product_type}
      />
      <Field
        label="Điểm bán chính"
        hint="Tối đa 3 ý, ví dụ: nhỏ gọn, sạc USB-C, bảo hành 6 tháng"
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
        label="Màu sắc và chất liệu thật"
        hint="Ví dụ: nhựa Tritan màu kem"
        error={errors.colors_materials}
      >
        <input
          type="text"
          value={form.colors_materials}
          maxLength={300}
          onChange={set("colors_materials")}
        />
      </Field>
      <Field label="Kích thước thật (nếu có)" error={errors.product_size}>
        <input
          type="text"
          value={form.product_size}
          maxLength={100}
          onChange={set("product_size")}
        />
      </Field>
      <UploadPicker
        label={`Ảnh sản phẩm (tối đa ${maxFiles} ảnh)`}
        hint={`JPG, PNG hoặc WebP, mỗi ảnh tối đa ${Math.floor((config.uploadKinds.product?.maxBytes ?? config.maxInputBytes) / 1048576)} MB. ${MIN_SIDE_HINT}. Tải ảnh rõ, đủ sáng.`}
        uploads={product}
        accept={ACCEPT.product(config)}
        maxFiles={maxFiles}
        error={product.readyIDs.length ? undefined : errors.files}
      />
      {product.ready.length >= 2 && (
        <ChoiceField
          label="Ảnh chuẩn màu nhất"
          hint="Đội ngũ dùng ảnh này để chọn đúng màu sản phẩm."
          value={primary}
          options={product.ready.map((r) => ({ code: r.id, label: r.name }))}
          onChange={(v) => patch({ primary_file_id: v })}
          error={errors.primary_file_id}
          optional
        />
      )}
      <ChoiceCards
        legend="Cách thể hiện sản phẩm"
        required={isFashion(form.product_type, config)}
        value={form.presentation_type}
        options={onlyServerOptions(
          config,
          "presentation_type",
          presentationOptions(form.product_type, config),
        )}
        onChange={(v) => patch({ presentation_type: v })}
        error={errors.presentation_type}
      />
    </section>
  );

  const stepTwo = (
    <section className="media-orders__group" hidden={step !== 2} aria-label={STEPS[1]}>
      <ChoiceField
        label="Đăng ở đâu"
        value={form.purpose}
        options={PURPOSES}
        onChange={(v) => setForm((f) => applyPurpose(type, f, v, config))}
      />
      {showPlacement(form.purpose) && (
        <ChoiceCards
          legend="Định dạng đăng"
          required
          value={form.placement}
          options={placements.map((p) => ({
            code: p.placement,
            label: label(PLACEMENTS, p.placement),
            hint: p.aspect_ratio,
          }))}
          onChange={(v) => setForm((f) => applyPlacement(type, f, v, config))}
          columns={3}
        />
      )}
      <div className="media-orders__ratio">
        <span>
          Tỉ lệ khung: <strong>{form.aspect_ratio}</strong>
          {!form.aspect_custom && " (tự điền theo nơi đăng)"}
        </span>
        <button
          type="button"
          className="studio-secondary-button"
          onClick={() => patch({ aspect_custom: !form.aspect_custom })}
        >
          {form.aspect_custom ? "Dùng tỉ lệ tự điền" : "Đổi"}
        </button>
      </div>
      {form.aspect_custom && (
        <>
          <Field label="Chọn hoặc nhập tỉ lệ khác (từ 1:3 đến 3:1)" error={errors.aspect_ratio}>
            <select
              value={ratioIsPreset ? form.aspect_ratio : "other"}
              onChange={(e) =>
                e.target.value !== "other" && patch({ aspect_ratio: e.target.value })
              }
            >
              {ASPECT_RATIO_PRESETS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value="other">Khác</option>
            </select>
          </Field>
          {!ratioIsPreset && (
            <Field label="Nhập tỉ lệ khác (ví dụ 2:3)">
              <input
                type="text"
                value={form.aspect_ratio}
                maxLength={5}
                onChange={set("aspect_ratio")}
              />
            </Field>
          )}
        </>
      )}
      {!form.aspect_custom && errors.aspect_ratio && (
        <small className="media-orders__error">{errors.aspect_ratio}</small>
      )}

      <Stepper
        label={`Số ${noun} cần làm`}
        min={1}
        max={maxQty}
        value={quantity}
        onChange={setQty}
        error={errors.quantity}
      />
      {quantity > 1 && <small className="media-orders__hint">{QUANTITY_NOTE}</small>}

      {type === "photo" ? (
        <>
          <ChoiceField
            label="Loại ảnh cần"
            value={form.image_role}
            options={onlyServerOptions(config, "image_role", IMAGE_ROLES_UI)}
            onChange={(v) =>
              patch({ image_role: v, ...(v === "mixed" ? { mix: evenSplit(quantity) } : {}) })
            }
          />
          {showMix(type, form) && (
            <fieldset className="media-orders__fieldset" aria-label="Số ảnh theo từng loại">
              <legend>Số ảnh theo từng loại (tổng {quantity})</legend>
              {MIX_KINDS.map((k) => (
                <Stepper
                  key={k.code}
                  label={k.label}
                  value={form.mix[k.code as MixKind]}
                  max={quantity}
                  onChange={(n) => setMix(k.code as MixKind, n)}
                />
              ))}
              <small className={errors.mix ? "media-orders__error" : "media-orders__hint"}>
                {errors.mix ?? `Đã chia ${mixTotal(form.mix)}/${quantity} ảnh.`}
              </small>
            </fieldset>
          )}
        </>
      ) : (
        <>
          <ChoiceCards
            legend="Kiểu video"
            required
            value={form.video_type}
            options={onlyServerOptions(config, "video_type", VIDEO_TYPES)}
            onChange={(v) => patch({ video_type: v })}
          />
          {form.video_type === "demo" && (
            <small className="media-orders__warn">
              Video trình diễn nên có video thật sản phẩm đang dùng. Bạn có thể tải ở mục “Tùy chọn
              thêm” bên dưới.
            </small>
          )}
          <p className="media-orders__fixed">Video 15 giây</p>
        </>
      )}

      <ChoiceCards
        legend="Phong cách"
        value={styleValue}
        options={onlyServerOptions(config, "style_preset", STYLE_PRESETS).map((s) => ({
          code: s.code,
          label: s.label,
          hint: s.hint,
          swatch: s.color,
        }))}
        onChange={(v) => patch({ style_preset: v })}
      />

      {type === "video" && (
        <>
          <ChoiceField
            label="Âm thanh"
            value={form.audio_mode}
            options={onlyServerOptions(config, "audio_mode", AUDIO_MODES)}
            onChange={(v) => patch({ audio_mode: v })}
          />
          {hasAudioMusic(form) && (
            <ChoiceField
              label="Nhạc nền"
              value={form.music}
              options={MUSICS_UI}
              onChange={(v) => patch({ music: v })}
            />
          )}
          {hasVoice(form) && (
            <>
              <ChoiceField
                label="Giọng đọc"
                value={form.voice}
                options={onlyServerOptions(config, "voice", VOICES_UI)}
                onChange={(v) => patch({ voice: v })}
              />
              <ChoiceCards
                legend="Lời thoại"
                required
                value={form.script_mode}
                options={onlyServerOptions(config, "script_mode", SCRIPT_MODES)}
                onChange={(v) => patch({ script_mode: v })}
              />
              {showCustomScript(form) && (
                <Field
                  label="Nội dung lời thoại"
                  hint={`Từ ${config.scriptMin} đến ${config.scriptMax} ký tự, vừa cho video 15 giây (đang ${[...form.script_text.trim()].length}).`}
                  error={errors.script_text}
                >
                  <textarea
                    rows={4}
                    value={form.script_text}
                    maxLength={config.scriptMax + 50}
                    onChange={set("script_text")}
                  />
                </Field>
              )}
              <ChoiceField
                label="Phụ đề"
                value={form.subtitles}
                options={SUBTITLES}
                onChange={(v) => patch({ subtitles: v })}
              />
            </>
          )}
        </>
      )}

      <details className="media-orders__more">
        <summary>Tùy chọn thêm</summary>
        <div className="media-orders__more-body">
          <UploadPicker
            label={`Ảnh mẫu bạn thích (tối đa ${MAX_REFERENCE_IMAGES} ảnh)`}
            hint="Ảnh bạn muốn đội ngũ tham khảo về bố cục, màu sắc."
            uploads={reference}
            accept={ACCEPT.reference(config)}
            maxFiles={MAX_REFERENCE_IMAGES}
          />
          <Field label="Link mẫu" error={errors.reference_url}>
            <input
              type="url"
              value={form.reference_url}
              maxLength={500}
              onChange={set("reference_url")}
            />
          </Field>
          <Field label="Mô tả thêm" error={errors.style_notes}>
            <textarea
              rows={2}
              value={form.style_notes}
              maxLength={1000}
              onChange={set("style_notes")}
            />
          </Field>
          <Field
            label="Chữ chèn lên hình/video"
            hint="Ghi đúng từng chữ. Để trống nếu không chèn."
            error={errors.overlay_text}
          >
            <input
              type="text"
              value={form.overlay_text}
              maxLength={120}
              onChange={set("overlay_text")}
            />
          </Field>
          {form.overlay_text.trim() && (
            <ChoiceField
              label="Vị trí chữ"
              value={form.overlay_position}
              options={OVERLAY_POSITIONS}
              onChange={(v) => patch({ overlay_position: v })}
            />
          )}
          <label className="media-orders__choice">
            <input
              type="checkbox"
              checked={form.logo_on}
              onChange={(e) => patch({ logo_on: e.target.checked })}
            />
            Chèn logo của shop tôi
          </label>
          {form.logo_on && (
            <UploadPicker
              label="File logo (PNG nền trong)"
              hint="Tối đa 5 MB."
              uploads={logo}
              accept={ACCEPT.logo(config)}
              maxFiles={1}
              multiple={false}
              error={errors.logo}
            />
          )}
          <ChipsField
            label="Không được làm thêm"
            value={form.avoid_options}
            options={AVOID_OPTIONS_UI.filter(
              (a) => a.code !== "retouch_skin" || showRetouchSkin(form),
            )}
            onChange={(v) => patch({ avoid_options: v })}
          />
          {type === "video" && (
            <>
              <ChoiceField
                label="Cảnh mở đầu"
                value={form.opening_style}
                options={onlyServerOptions(config, "opening_style", OPENING_STYLES)}
                onChange={(v) => patch({ opening_style: v })}
              />
              <Field label="Ghi chú cảnh mở đầu" error={errors.opening_scene}>
                <input
                  type="text"
                  value={form.opening_scene}
                  maxLength={300}
                  onChange={set("opening_scene")}
                />
              </Field>
              <ChoiceField
                label="Nhịp video"
                value={form.pace}
                options={PACES}
                onChange={(v) => patch({ pace: v })}
              />
              <ChoiceField
                label="Kêu gọi cuối video"
                value={form.cta_type}
                options={onlyServerOptions(config, "cta_type", CTA_TYPES)}
                onChange={(v) => patch({ cta_type: v })}
              />
              {showCtaText(form) && (
                <Field label="Nội dung kêu gọi" error={errors.cta}>
                  <input type="text" value={form.cta} maxLength={100} onChange={set("cta")} />
                </Field>
              )}
              <UploadPicker
                label="Video thật tham khảo (MP4, MOV)"
                hint="Tối đa 30 giây và 100 MB."
                uploads={refVideo}
                accept={ACCEPT.reference_video(config)}
                maxFiles={1}
                multiple={false}
              />
            </>
          )}
          <Field label="Lưu ý khác" error={errors.customer_notes}>
            <textarea
              rows={2}
              value={form.customer_notes}
              maxLength={1000}
              onChange={set("customer_notes")}
            />
          </Field>
        </div>
      </details>
    </section>
  );

  const rows: Array<[string, string, number]> = [
    ["Sản phẩm", `${form.product_name.trim()} (${form.product_type})`, 1],
    ["Ảnh sản phẩm đã tải", `${product.readyIDs.length} ảnh`, 1],
    ...(form.presentation_type
      ? ([["Cách thể hiện", label(PRESENTATION_TYPES, form.presentation_type), 1]] as Array<
          [string, string, number]
        >)
      : []),
    [
      "Đăng ở đâu",
      `${label(PURPOSES, form.purpose)}${showPlacement(form.purpose) ? `, ${label(PLACEMENTS, form.placement)}` : ""}, tỉ lệ ${form.aspect_ratio}`,
      2,
    ],
    ["Số lượng", `${quantity} ${noun}`, 2],
    [
      type === "photo" ? "Loại ảnh" : "Kiểu video",
      type === "photo"
        ? form.image_role === "mixed"
          ? `Bộ nhiều loại (${MIX_KINDS.map((k) => `${k.label} ${form.mix[k.code as MixKind]}`).join(", ")})`
          : label(IMAGE_ROLES_UI, form.image_role)
        : `${label(VIDEO_TYPES, form.video_type)}, 15 giây`,
      2,
    ],
    ["Phong cách", label(STYLE_PRESETS, styleValue), 2],
    ...(type === "video"
      ? ([["Âm thanh", label(AUDIO_MODES, form.audio_mode), 2]] as Array<[string, string, number]>)
      : []),
    ...(form.overlay_text.trim()
      ? ([["Chữ chèn", form.overlay_text.trim(), 2]] as Array<[string, string, number]>)
      : []),
    ...(form.logo_on
      ? ([["Logo", logo.readyIDs.length ? "Chèn logo shop" : "Chưa tải file logo", 2]] as Array<
          [string, string, number]
        >)
      : []),
  ];
  const flagTexts = flags.flatMap((f) => (RISK_WARNING_TEXT[f] ? [RISK_WARNING_TEXT[f]] : []));

  const stepThree = (
    <section className="media-orders__group" hidden={step !== 3} aria-label={STEPS[2]}>
      <dl className="media-orders__summary">
        {rows.map(([k, v, s]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              {v}{" "}
              <button type="button" className="media-orders__link" onClick={() => go(s)}>
                Sửa
              </button>
            </dd>
          </div>
        ))}
      </dl>
      {type === "video" && hasAudioMusic(form) && (
        <small className="media-orders__hint">{MUSIC_NOTE}</small>
      )}
      {[...flagTexts, ...warnings].length > 0 && (
        <ul className="media-orders__alerts" aria-label="Lưu ý trước khi gửi">
          {[...flagTexts, ...warnings].map((w) => (
            <li key={w} className="media-orders__warn">
              {w}
            </li>
          ))}
        </ul>
      )}
      <section className="media-orders__cost" aria-live="polite">
        <strong>
          Đơn này trừ {units} {unitLabel(type)}
        </strong>
        <span>
          {have === null
            ? `Số ${unitLabel(type)} còn lại: —`
            : `Bạn còn ${have} ${unitLabel(type)}.${lacking ? " Chưa đủ lượt cho đơn này." : ""}`}
        </span>
        {lacking && (
          <a href={BUY_PLAN_HREF} target="_blank" rel="noopener noreferrer">
            Mua thêm gói có {unitLabel(type)} (mở tab mới, đơn của bạn được giữ nguyên)
          </a>
        )}
        <span>{deliveryText(type, quantity)}</span>
        <span>
          Hệ thống trừ lượt ngay khi đặt. Bạn chỉ hủy và nhận lại lượt được khi đội ngũ chưa nhận
          làm.
        </span>
      </section>
      <label className="media-orders__choice">
        <input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />
        <span>{RIGHTS_TEXT}</span>
      </label>
      {errors.rights_confirmed && (
        <small className="media-orders__error">{errors.rights_confirmed}</small>
      )}
    </section>
  );

  return (
    <form className="media-orders__form" onSubmit={next} noValidate ref={top}>
      <p className="media-orders__lead">
        {type === "photo"
          ? `Đội ngũ LIVENTO làm ảnh sản phẩm theo yêu cầu của bạn. Mỗi ảnh trừ ${config.unitsPerItem.photo} lượt ảnh.`
          : `Đội ngũ LIVENTO làm video sản phẩm theo yêu cầu của bạn. Mỗi video trừ ${config.unitsPerItem.video} lượt video.`}
      </p>
      <StepBar steps={STEPS} current={step} onGo={go} />
      {stepOne}
      {stepTwo}
      {stepThree}
      <NoticeLine notice={notice} />
      <div className="media-orders__nav">
        {step > 1 && (
          <button
            type="button"
            className="studio-secondary-button"
            disabled={busy}
            onClick={() => go(step - 1)}
          >
            Quay lại
          </button>
        )}
        <button
          type="submit"
          className="studio-primary-button"
          disabled={busy || (step === 3 && lacking)}
        >
          {step < 3 ? "Tiếp tục" : busy ? "Đang gửi đơn…" : "Xác nhận và đặt đơn"}
        </button>
      </div>
    </form>
  );
}
