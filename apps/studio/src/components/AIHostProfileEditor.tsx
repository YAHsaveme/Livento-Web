import { useRef, useState } from "react";
import type { AIHost } from "../types";
import { aiHostProfileError, aiHostSaveError } from "./aiHostProfileRules";

export function AIHostProfileEditor({
  host,
  onSave,
}: {
  host: AIHost;
  onSave: (name: string, description: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(host.name);
  const [description, setDescription] = useState(host.description || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const pending = useRef(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    const validation = aiHostProfileError(name, description);
    setError(validation);
    if (validation) return;
    pending.current = true;
    setSaving(true);
    try {
      await onSave(name.normalize("NFC").trim().replace(/ +/g, " "), description.trim());
      setEditing(false);
      setSaved(true);
    } catch (error) {
      setError(aiHostSaveError(error));
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <>
      {!editing ? (
        <button
          type="button"
          className="action-button secondary compact"
          onClick={() => {
            setName(host.name);
            setDescription(host.description || "");
            setError("");
            setSaved(false);
            setEditing(true);
          }}
        >
          Đổi tên
        </button>
      ) : (
        <form onSubmit={save} aria-label="Sửa hồ sơ người dẫn" noValidate>
          <div className="form-grid">
            <label>
              Tên người dẫn
              <input
                autoFocus
                value={name}
                disabled={saving}
                minLength={1}
                maxLength={48}
                required
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label>
              Mô tả ngắn
              <input
                value={description}
                disabled={saving}
                maxLength={500}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
          </div>
          <p className="field-help">
            Người dẫn dùng tên này khi tự giới thiệu. Đổi tên áp dụng từ phiên mới.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="button-row">
            <button type="submit" className="action-button primary compact" disabled={saving}>
              {saving ? "Đang lưu…" : "Lưu thay đổi"}
            </button>
            <button
              type="button"
              className="action-button secondary compact"
              disabled={saving}
              onClick={() => setEditing(false)}
            >
              Hủy
            </button>
          </div>
        </form>
      )}
      {saved && <p role="status">Đã cập nhật hồ sơ người dẫn.</p>}
    </>
  );
}
