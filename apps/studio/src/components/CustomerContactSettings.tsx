import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { ApiError } from "../api/errors";
import type { ContactConsent, ContactProfile } from "../api/customerProfile";
import { Panel } from "./common";

function ConsentOptions() {
  return (
    <>
      <option value="unknown">Chưa lựa chọn</option>
      <option value="opted_in">Đồng ý</option>
      <option value="opted_out">Không đồng ý</option>
    </>
  );
}

// 09xx xxx xxx -> +849xx xxx xxx; anything else is left for the international-format check.
const toInternational = (value: string) => {
  const compact = value.replace(/[\s.()-]/g, "");
  // 0912…, 84912…, +840912… (stray trunk 0) all become +84912…
  const national = compact.replace(/^\+?84(?=0?\d{9,10}$)0?/, "0");
  return /^0\d{9,10}$/.test(national) ? `+84${national.slice(1)}` : compact;
};

export function CustomerContactSettings() {
  const [profile, setProfile] = useState<ContactProfile | null>(null);
  const [phone, setPhone] = useState("");
  const [emailConsent, setEmailConsent] = useState<ContactConsent>("unknown");
  const [phoneConsent, setPhoneConsent] = useState<ContactConsent>("unknown");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  function applyProfile(result: ContactProfile) {
    setProfile(result);
    setPhone(result.phone_e164 ?? "");
    setEmailConsent(result.survey_email_consent);
    setPhoneConsent(result.survey_phone_consent);
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .readContactProfile()
      .then(
        (result) => {
          if (active) applyProfile(result);
        },
        () => {
          if (active) setError("Không tải được thông tin liên hệ.");
        },
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAttempt]);

  async function save() {
    if (!profile || saving) return;
    const typed = phone.trim() || null;
    const phoneValue = typed === null ? null : toInternational(typed);
    setSaved(false);
    setError("");
    if (phoneValue !== null && !/^\+[1-9]\d{7,14}$/.test(phoneValue)) {
      setError("Số điện thoại chưa đúng. Nhập dạng 0912345678 hoặc +84912345678.");
      return;
    }
    setSaving(true);
    try {
      const result = await api.updateContactProfile({
        phone_e164: phoneValue,
        survey_email_consent: emailConsent,
        survey_phone_consent: phoneConsent,
      });
      applyProfile(result);
      setSaved(true);
    } catch (caught) {
      setError(
        caught instanceof ApiError && caught.code === "PHONE_VERIFICATION_REQUIRED"
          ? "Số điện thoại cần được xác minh trước. Hiện chưa đổi được số; email vẫn lưu bình thường."
          : "Chưa lưu được. Thử lại.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="Thông tin liên hệ" icon={Phone}>
      <p>Số điện thoại là tùy chọn. Bạn chọn nhận khảo sát riêng cho từng kênh.</p>
      {loading && <p role="status">Đang tải thông tin liên hệ…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !profile && (
        <button
          type="button"
          className="action-button secondary"
          onClick={() => setLoadAttempt((value) => value + 1)}
        >
          Thử lại
        </button>
      )}
      {!loading && profile && (
        <form
          className="list-stack"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          onChange={() => setSaved(false)}
        >
          <fieldset className="form-grid" disabled={saving}>
            <label>
              Số điện thoại (không bắt buộc)
              <input
                type="tel"
                autoComplete="tel"
                value={phone}
                maxLength={16}
                placeholder="0912345678"
                aria-describedby="contact-phone-hint"
                onChange={(event) => setPhone(event.target.value)}
              />
            </label>
            <p id="contact-phone-hint">Để trống nếu muốn xóa số điện thoại.</p>
            <label>
              Nhận khảo sát qua email
              <select
                value={emailConsent}
                onChange={(event) => setEmailConsent(event.target.value as ContactConsent)}
              >
                <ConsentOptions />
              </select>
            </label>
            <label>
              Nhận khảo sát qua điện thoại
              <select
                value={phoneConsent}
                onChange={(event) => setPhoneConsent(event.target.value as ContactConsent)}
              >
                <ConsentOptions />
              </select>
            </label>
            <button type="submit" className="action-button primary" disabled={saving}>
              {saving ? "Đang lưu…" : "Lưu thông tin liên hệ"}
            </button>
          </fieldset>
          {saving && <p role="status">Đang lưu thông tin liên hệ…</p>}
          {saved && <p role="status">Đã lưu thông tin liên hệ.</p>}
        </form>
      )}
    </Panel>
  );
}
