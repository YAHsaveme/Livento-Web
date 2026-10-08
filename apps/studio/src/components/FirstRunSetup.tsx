import { Sparkles } from "lucide-react";
import { useState } from "react";
import { ActionButton, Panel } from "./common";

export function FirstRunSetup({
  busy,
  onStart,
}: {
  busy: boolean;
  onStart: (name: string, description: string) => void;
}) {
  const [name, setName] = useState("Trúc Ly");
  const [description, setDescription] = useState("KOL AI bán hàng livestream");
  return (
    <Panel title="Thiết lập ban đầu" icon={Sparkles}>
      <p>
        Workspace của bạn chưa có KOL AI. Tạo KOL AI đầu tiên cùng một phiên livestream để mở khóa
        toàn bộ Studio. Bạn có thể đổi tên, giọng và cấu hình sau.
      </p>
      <div className="form-grid">
        <label>
          Tên KOL AI
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={120}
            placeholder="Tên KOL AI"
          />
        </label>
        <label>
          Mô tả
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            placeholder="Vai trò và lĩnh vực"
          />
        </label>
      </div>
      <div className="button-row">
        <ActionButton
          icon={Sparkles}
          label="Tạo KOL AI và phiên đầu tiên"
          busy={busy}
          disabled={name.trim().length < 2}
          onClick={() => onStart(name.trim(), description.trim())}
        />
      </div>
    </Panel>
  );
}
