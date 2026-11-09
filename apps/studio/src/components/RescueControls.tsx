import { useCallback, useEffect, useRef, useState } from "react";
import { OctagonX, Pause, Play, Power, ShieldAlert, VolumeX } from "lucide-react";
import { api } from "../api";
import { canRunCommand, shownExecutions } from "../features/studio-actions/executionOutcome";
import {
  hasOutcomesCapability,
  merchantOutcomesFlag,
  newestHold,
} from "../features/merchant-outcomes/availability";
import {
  forgetBinding,
  loadBinding,
  saveBinding,
} from "../features/merchant-outcomes/pendingCommands";
import { generationIsOlder } from "../features/studio-actions/executionOutcome";
import { holdText } from "../features/merchant-outcomes/text";
import { MerchantOutcomesBlock } from "./MerchantOutcomesBlock";
import { useMerchantOutcomes } from "../features/merchant-outcomes/useMerchantOutcomes";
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
  merchantOutcomes = merchantOutcomesFlag(),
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
    onIssued?: (commandID: string) => void,
  ) => Promise<unknown>;
  // Used when the execution state cannot be read: the legacy stop route, where
  // the server decides (409 while alive, allowed once the execution is dead).
  onForceEmergencyStop: () => void;
  // P0-FB-021 feature flag (default off). The slice also needs the backend capability.
  merchantOutcomes?: boolean;
}) {
  const [execution, setExecution] = useState<{
    state: ExecutionState;
    capabilities: ExecutionCapabilities;
  } | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [last, setLast] = useState<ExecutionCommandResponse | null>(null);

  // P0-FB-021 binding (flag on): the last CONFIRMED generation + outcomes capability of this
  // stream. A failed hot-state read (Runtime down) must not drop it, otherwise the durable
  // terminal could neither stay visible nor be read after a reload.
  const ctxKey = `${tenantID}|${stream.id}`;
  const [binding, setBinding] = useState<{ key: string; generation: string } | null>(null);
  useEffect(() => {
    if (!merchantOutcomes) return;
    const b = loadBinding(window.sessionStorage, {
      userID: api.userID,
      tenantID,
      sessionID: stream.id,
    });
    const usable = b && !generationIsOlder(b.generation, shownExecutions.generationOf(stream.id));
    setBinding(usable && b ? { key: ctxKey, generation: b.generation } : null);
    if (b) shownExecutions.confirmEligibility(tenantID, stream.id);
    // A restored (usable) binding is an authoritative identity too: advance the SHARED watermark.
    if (usable && b) shownExecutions.advanceGeneration(stream.id, b.generation);
  }, [merchantOutcomes, ctxKey, tenantID, stream.id]);
  const adoptBinding = useCallback(
    (generation: string) => {
      if (generationIsOlder(generation, shownExecutions.generationOf(stream.id))) return;
      shownExecutions.advanceGeneration(stream.id, generation); // one shared watermark
      setBinding({ key: ctxKey, generation });
      saveBinding(
        window.sessionStorage,
        { userID: api.userID, tenantID, sessionID: stream.id },
        { generation },
      );
    },
    [ctxKey, tenantID, stream.id],
  );
  // Flag on: responses of an older request / another stream never paint (W1 fence).
  const requestSeq = useRef(0);
  const watermark = useRef<{ key: string; seq: number } | null>(null);
  const refresh = useCallback(() => {
    const seq = ++requestSeq.current;
    api
      .getAIRuntimeExecution(tenantID, stream.id)
      .then((loaded) => {
        // Flag on: an older request, or a response for another stream/workspace, never paints.
        if (merchantOutcomes && seq !== requestSeq.current) return;
        if (
          merchantOutcomes &&
          (loaded.state.business_session_id !== stream.id || loaded.state.tenant_id !== tenantID)
        )
          return;
        // A response for an OLDER generation than the one already confirmed is rejected before ANY
        // local state, binding or persisted binding changes (same gate as the shared store).
        if (
          merchantOutcomes &&
          generationIsOlder(loaded.state.generation, shownExecutions.generationOf(stream.id))
        )
          return;
        // Within one identity a lower execution sequence is an OLDER hot read: rejected. The
        // watermark survives failed reads (31 -> error -> 29 is still rejected).
        const idKey = [
          loaded.state.tenant_id,
          loaded.state.business_session_id,
          loaded.state.runtime_session_id,
          loaded.state.generation,
        ].join("|");
        const mark = watermark.current;
        if (
          merchantOutcomes &&
          mark !== null &&
          mark.key === idKey &&
          loaded.state.sequence < mark.seq
        )
          return;
        watermark.current = { key: idKey, seq: loaded.state.sequence };
        setExecution(loaded);
        shownExecutions.observe(tenantID, stream.id, loaded);
        setLoadFailed(false);
        if (merchantOutcomes) {
          const same =
            loaded.state.business_session_id === stream.id && loaded.state.tenant_id === tenantID;
          if (same && hasOutcomesCapability(loaded.capabilities))
            adoptBinding(loaded.state.generation);
          else if (same) {
            setBinding(null);
            forgetBinding(window.sessionStorage, {
              userID: api.userID,
              tenantID,
              sessionID: stream.id,
            });
          }
        }
      })
      .catch(() => {
        if (merchantOutcomes && seq !== requestSeq.current) return;
        shownExecutions.forget(stream.id);
        setExecution(null);
        setLoadFailed(true);
      });
  }, [tenantID, stream.id, merchantOutcomes, adoptBinding]);
  useEffect(refresh, [refresh, stream.status, runtimeKey]);

  const boundGeneration = binding?.key === ctxKey ? binding.generation : undefined;
  // Flag AND a confirmed backend capability binding (D1). Survives a hot-state failure on
  // purpose. Without BOTH, nothing below changes the pre-021 behavior.
  const outcomesOn = merchantOutcomes && Boolean(boundGeneration);
  // Slice on: state of another stream/workspace/GENERATION (business_session_id must equal the
  // Studio stream id) is never shown, compared for Hold, or used to pin a command.
  // Flag on (independent of capability discovery): state of another stream/workspace is never
  // shown, compared for Hold, or used to pin a command; with the capability binding the
  // GENERATION must match too.
  const shown =
    merchantOutcomes &&
    execution &&
    (execution.state.business_session_id !== stream.id ||
      execution.state.tenant_id !== tenantID ||
      (outcomesOn && execution.state.generation !== boundGeneration))
      ? null
      : execution;
  const onStaleGeneration = useCallback(
    (current?: string) => {
      shownExecutions.forget(stream.id); // never pin a command to the old generation
      if (current) adoptBinding(current);
      refresh();
    },
    [adoptBinding, refresh, stream.id],
  );
  const outcomes = useMerchantOutcomes({
    enabled: outcomesOn,
    tenantID,
    sessionID: stream.id,
    generation: boundGeneration,
    reloadKey: String(runtimeKey ?? ""),
    onStaleGeneration,
  });
  const liveKey = useRef(outcomes.key);
  liveKey.current = outcomes.key;
  const legacyHold = shown?.state.hold;
  // The retained outcomes fact takes part in the ordering even when it is stale or its Runtime
  // section is currently unavailable: a NEWER unknown blocks an OLDER known (watermark).
  const od = outcomes.view.data;
  const outcomesFact =
    od === null
      ? null
      : od.execution.availability === "available"
        ? { sequence: od.execution.data.sequence, held: od.execution.data.hold?.held }
        : od.max_sequence !== null
          ? { sequence: od.max_sequence, held: undefined }
          : null;
  // Unknown Hold is not "false" (flag on): neither Hold nor Resume is offered then. Hold is
  // the newest current-identity fact (higher execution sequence wins).
  const knownHold = newestHold(
    shown ? { sequence: shown.state.sequence, held: legacyHold?.held } : null,
    outcomesFact,
  );
  const holdKnown = !outcomesOn || typeof knownHold === "boolean";
  const held = knownHold === true;
  const run = (command: ExecutionCommand, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    if (command === "emergency_end" && !shown) {
      onForceEmergencyStop(); // never dead-end on an unreadable state
      return;
    }
    if (!outcomesOn) {
      void onCommand(command, shown?.state.generation, setLast).finally(refresh);
      return;
    }
    let issued = "";
    let answered = false;
    // Everything below is fenced against the CURRENT context: a command issued in session A
    // that finishes after the operator switched to B must not touch B (state, refresh,
    // fences), only its own context's pending id.
    const issuedKey = outcomes.key;
    const current = () => liveKey.current === issuedKey;
    void onCommand(
      command,
      shown?.state.generation,
      (result) => {
        answered = true;
        if (!current()) return;
        setLast(result);
        if (issued) outcomes.commandResult(issued, result, command);
      },
      (id) => {
        issued = id;
        outcomes.commandSending(id, command);
      },
    )
      .then(() => {
        // No outcome arrived: the result is UNKNOWN. Look it up; never resend.
        if (current() && issued && !answered) outcomes.commandUnknown(issued, command);
      })
      .finally(() => {
        if (!current()) return;
        refresh();
        outcomes.reload();
      });
  };
  const enabled = (command: ExecutionCommand) =>
    canOperate && canRunCommand(shown?.capabilities, command);
  // Emergency stop stays usable when the state read failed (force path).
  const emergencyEnabled = canOperate && (loadFailed || enabled("emergency_end"));
  const busy = (command: ExecutionCommand) =>
    busyAction === `ai-runtime-${command}` ||
    (command === "emergency_end" && busyAction === "stream-emergency-stop") ||
    (command === "end" && busyAction === "stream-stop");
  const outcome = outcomesOn ? undefined : last?.outcome;

  return (
    <Panel
      title="Điều khiển cứu hộ người dẫn AI"
      icon={ShieldAlert}
      action={
        !holdKnown ? (
          <StatusPill label={holdText(null)} tone="info" />
        ) : held ? (
          <StatusPill label="AI đang tạm giữ" tone="warn" />
        ) : (
          <StatusPill label="AI không tạm giữ" tone="info" />
        )
      }
    >
      <p>
        Tạm giữ AI dừng lời nói ở điểm an toàn; tín hiệu Facebook Live vẫn tiếp tục phát và phút
        live vẫn được tính khi phiên hoạt động. Chọn Tiếp tục AI để người dẫn nói tiếp, hoặc Kết
        thúc để dừng phiên.
      </p>
      <div className="command-actions">
        <ActionButton
          icon={held ? Play : Pause}
          label={held ? "Tiếp tục AI" : "Tạm giữ AI"}
          variant="secondary"
          busy={busy(held ? "resume" : "hold")}
          disabled={!enabled(held ? "resume" : "hold") || !holdKnown}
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
      {outcomesOn ? (
        <MerchantOutcomesBlock
          view={outcomes.view}
          commands={outcomes.commands}
          onReload={() => {
            refresh();
            outcomes.reload();
          }}
          onCheckCommand={outcomes.lookupCommand}
        />
      ) : null}
    </Panel>
  );
}
