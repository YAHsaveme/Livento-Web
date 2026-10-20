import { Phone } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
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
          if (active) setError("Không thể tải thông tin liên hệ. Vui lòng thử lại.");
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
    const phoneValue = phone.trim() || null;
    setSaved(false);
    setError("");
    if (phoneValue !== null && !/^\+[1-9]\d{7,14}$/.test(phoneValue)) {
      setError("Nhập số điện thoại gồm dấu + và 8–15 chữ số, bắt đầu bằng mã quốc gia.");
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
    } catch {
      setError("Không thể lưu thông tin liên hệ. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Panel title="Thông tin liên hệ và khảo sát" icon={Phone}>
      <p>Thông tin liên hệ của tài khoản. Lựa chọn nhận khảo sát độc lập cho từng kênh.</p>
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
                placeholder="+84912345678"
                aria-describedby="contact-phone-hint"
                onChange={(event) => setPhone(event.target.value)}
              />
            </label>
            <p id="contact-phone-hint">
              Dùng định dạng quốc tế E.164. Để trống để xóa số điện thoại.
            </p>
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
