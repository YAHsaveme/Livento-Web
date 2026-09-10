import { Archive, Lock } from "lucide-react";
import type { ActivityEvent } from "../types";
import { ActivityFeed } from "./ActivityFeed";
import { CheckItem, Panel } from "./common";

export function AuditPanel({ events }: { events: ActivityEvent[] }) {
  return (
    <div className="two-column">
      <ActivityFeed events={events} compact />
      <Panel title="Bằng chứng audit" icon={Lock}>
        <div className="check-list">
          <CheckItem>Request ID và idempotency key trên mọi thao tác ghi.</CheckItem>
          <CheckItem>Correlation ID đi từ platform adapter đến sự kiện Kafka.</CheckItem>
          <CheckItem>Credential nền tảng nhạy cảm không hiển thị trong UI.</CheckItem>
        </div>
      </Panel>
      <Panel title="Dịch vụ audit" icon={Archive}>
        <p className="policy-copy">
          Sức khỏe dịch vụ kiểm toán, dữ liệu phát lại sự kiện và kho JSONL được gom thành bằng
          chứng để truy vết mọi hành động của điều phối viên.
        </p>
      </Panel>
    </div>
  );
}
