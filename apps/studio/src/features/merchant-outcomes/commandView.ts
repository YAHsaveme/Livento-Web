import type { ExecutionCommandResponse } from "../../types";
import { correlates, type CommandExpectation } from "../studio-actions/executionOutcome";
import { safeMachineCode } from "./labels";
import type { CommandRecord } from "./types";

// What the operator sees for one command. Only a correlated status=applied is success.
export type CommandViewState =
  | "sending"
  | "accepted"
  | "applied"
  | "rejected"
  | "pending"
  | "not_recorded"
  | "unavailable"
  | "unknown";

export interface CommandView {
  id: string;
  command: string;
  state: CommandViewState;
  reason: string | null;
  effect: string | null;
}

// Not final: looked up again (read-only, original id, never re-sent) on refresh/focus and by the
// manual check. not_recorded stays here because right after an unknown POST result the audit
// may simply not have the row yet. It leaves this set only at applied/rejected (or when the id
// ages out of the bounded pending list).
export const isUnresolved = (state: CommandViewState) =>
  state === "pending" ||
  state === "accepted" ||
  state === "unknown" ||
  state === "unavailable" ||
  state === "not_recorded";

export const sendingView = (id: string, command: string): CommandView => ({
  id,
  command,
  state: "sending",
  reason: null,
  effect: null,
});

// Transport failure/timeout: the result is UNKNOWN, never "rejected".
export const unknownView = (id: string, command: string): CommandView => ({
  ...sendingView(id, command),
  state: "unknown",
});

export function viewFromResponse(
  id: string,
  result: ExecutionCommandResponse,
  expected?: Omit<CommandExpectation, "commandID">,
): CommandView {
  const o = result.outcome;
  const state =
    o.command_id !== id ||
    (expected !== undefined && !correlates(result, { ...expected, commandID: id }))
      ? "unknown"
      : o.status === "applied"
        ? "applied"
        : o.status === "rejected"
          ? "rejected"
          : "accepted";
  return {
    id,
    command: o.command,
    state,
    reason: safeMachineCode(o.reason_code),
    effect: safeMachineCode(o.effect),
  };
}

// The audit record is THIS command only if the outer record, the nested outcome and the request
// agree on id and command. Anything else is invalid: shown as unconfirmed, never as applied.
export function recordMatches(
  record: CommandRecord,
  requested: { id: string; command: string },
): boolean {
  if (record.command_id !== requested.id) return false;
  if (record.command !== null && record.command !== requested.command) return false;
  const o = record.outcome;
  if (o) {
    if (o.command_id !== requested.id) return false;
    if (o.command !== requested.command) return false;
  }
  return true;
}

export function viewFromRecord(
  record: CommandRecord,
  requested: { id: string; command: string },
): CommandView {
  const base = { id: requested.id, command: requested.command };
  if (!recordMatches(record, requested))
    return { ...base, state: "unknown", reason: null, effect: null };
  switch (record.state) {
    case "recorded": {
      const o = record.outcome;
      if (!o) return { ...base, state: "unknown", reason: null, effect: null };
      return {
        ...base,
        state: o.status === "accepted" ? "accepted" : o.status,
        reason: o.reason_code,
        effect: o.effect,
      };
    }
    case "pending":
      return { ...base, state: "pending", reason: null, effect: null };
    case "not_recorded":
      return { ...base, state: "not_recorded", reason: null, effect: null };
    default:
      return { ...base, state: "unavailable", reason: null, effect: null };
  }
}

const effects: Record<string, string> = {
  held_at_safe_boundary: "AI sẽ dừng ở ranh giới an toàn",
  resumed: "AI đã tiếp tục",
  speech_cancelled: "Đã ngắt lời (phiên vẫn tiếp tục)",
  closing_started: "Đang kết thúc (chưa hoàn tất)",
  ending_started: "Đang dừng (chưa hoàn tất)",
};

const commandNames: Record<string, string> = {
  hold: "Tạm giữ AI",
  resume: "Tiếp tục AI",
  interrupt: "Ngắt lời",
  end: "Kết thúc",
  emergency_end: "Dừng khẩn cấp",
};

export const commandName = (c: string) => commandNames[c] ?? "Lệnh";

export function commandText(v: CommandView): string {
  const name = commandName(v.command);
  switch (v.state) {
    case "sending":
      return `${name}: đang gửi…`;
    case "accepted":
      return `${name}: đã nhận, chưa có kết quả áp dụng`;
    case "applied":
      return `${name}: đã áp dụng${v.effect && effects[v.effect] ? ` · ${effects[v.effect]}` : ""}`;
    case "rejected":
      return `${name}: bị từ chối${v.reason ? ` (${v.reason})` : ""}`;
    case "pending":
      return `${name}: chưa xác nhận kết quả (đang chờ)`;
    case "not_recorded":
      return `${name}: hệ thống chưa ghi nhận lệnh này`;
    case "unavailable":
      return `${name}: chưa đọc được kết quả lệnh`;
    default:
      return `${name}: chưa xác nhận kết quả`;
  }
}
