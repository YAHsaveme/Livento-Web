import { useCallback, useEffect, useState } from "react";
import { OctagonX, Pause, Play, Power, ShieldAlert, VolumeX } from "lucide-react";
import { api } from "../api";
import { canRunCommand, shownExecutions } from "../features/studio-actions/executionOutcome";
import type {
  ExecutionCapabilities,
  ExecutionCommand,
  ExecutionCommandResponse,
  ExecutionState,
  StreamSession,
} from "../types";
import { ActionButton, Panel, StatusPill } from "./common";

// P0-FB-016 minimum rescue controls. AI Hold is shown separately from the
// business stream status: holding the AI never pauses the stream or platform.
export function RescueControls({
  tenantID,
  stream,
  runtimeKey,
  canOperate,
  busyAction,
  onCommand,
  onForceEmergencyStop,
}: {
  tenantID: string;
  stream: StreamSession;
  // Reload the execution state when the stream goes live or a runtime starts.
  runtimeKey?: string;
  canOperate: boolean;
  busyAction: string | null;
  onCommand: (
    command: ExecutionCommand,
    expectedGeneration: string | undefined,
    onOutcome: (result: ExecutionCommandResponse) => void,
  ) => Promise<unknown>;
  // Used when the execution state cannot be read: the legacy stop route, where
  // the server decides (409 while alive, allowed once the execution is dead).
  onForceEmergencyStop: () => void;
}) {
  const [execution, setExecution] = useState<{
    state: ExecutionState;
    capabilities: ExecutionCapabilities;
  } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [last, setLast] = useState<ExecutionCommandResponse | null>(null);

  const refresh = useCallback(() => {
    api
      .getAIRuntimeExecution(tenantID, stream.id)
      .then((loaded) => {
        shownExecutions.remember(stream.id, {
          generation: loaded.state.generation,
          capabilities: loaded.capabilities,
        });
        setExecution(loaded);
        setLoadFailed(false);
      })
      .catch(() => {
        shownExecutions.forget(stream.id);
        setExecution(null);
        setLoadFailed(true);
      });
  }, [tenantID, stream.id]);
  useEffect(refresh, [refresh, stream.status, runtimeKey]);

  const held = execution?.state.hold?.held === true;
  const run = (command: ExecutionCommand, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    if (command === "emergency_end" && !execution) {
      onForceEmergencyStop(); // never dead-end on an unreadable state
      return;
    }
    void onCommand(command, execution?.state.generation, setLast).finally(refresh);
  };
  const enabled = (command: ExecutionCommand) =>
    canOperate && canRunCommand(execution?.capabilities, command);
  // Emergency stop stays usable when the state read failed (force path).
  const emergencyEnabled = canOperate && (loadFailed || enabled("emergency_end"));
  const busy = (command: ExecutionCommand) =>
    busyAction === `ai-runtime-${command}` ||
    (command === "emergency_end" && busyAction === "stream-emergency-stop") ||
    (command === "end" && busyAction === "stream-stop");
  const outcome = last?.outcome;

  return (
    <Panel
      title="Điều khiển cứu hộ KOL AI"
      icon={ShieldAlert}
      action={
        held ? (
          <StatusPill label="AI đang tạm giữ" tone="warn" />
        ) : (
          <StatusPill label="AI không tạm giữ" tone="info" />
        )
      }
    >
      <div className="command-actions">
        <ActionButton
          icon={held ? Play : Pause}
          label={held ? "Tiếp tục AI" : "Tạm giữ AI"}
          variant="secondary"
          busy={busy(held ? "resume" : "hold")}
          disabled={!enabled(held ? "resume" : "hold")}
          onClick={() => run(held ? "resume" : "hold")}
        />
        <ActionButton
          icon={VolumeX}
          label="Ngắt lời"
          variant="secondary"
          busy={busy("interrupt")}
          disabled={!enabled("interrupt")}
          onClick={() => run("interrupt")}
        />
        <ActionButton
          icon={Power}
          label="Kết thúc"
          variant="secondary"
          busy={busy("end")}
          disabled={!enabled("end")}
          onClick={() =>
            run(
              "end",
              "Kết thúc phiên AI ngay lập tức? Sẽ không có lời kết được đọc cho người xem.",
            )
          }
        />
        <ActionButton
          icon={OctagonX}
          label="Dừng khẩn cấp"
          variant="danger"
          busy={busy("emergency_end")}
          disabled={!emergencyEnabled}
          onClick={() =>
            run("emergency_end", "Dừng khẩn cấp: cắt lời ngay, không có lời kết. Tiếp tục?")
          }
        />
      </div>
      {loadFailed ? (
        <div className="inline-controls">
          <span>Không đọc được trạng thái AI. Dừng khẩn cấp vẫn dùng được.</span>
          <ActionButton icon={Play} label="Tải lại" variant="secondary" compact onClick={refresh} />
        </div>
      ) : null}
      <div className="inline-controls">
        <span>Trạng thái phiên: {stream.status}</span>
        {outcome ? (
          <span>
            {outcome.command}: {outcome.status}
            {outcome.reason_code ? ` (${outcome.reason_code})` : ""}
            {outcome.effect ? ` · ${outcome.effect}` : ""}
          </span>
        ) : null}
      </div>
    </Panel>
  );
}
