import {
  creditUUID,
  parseCreditInput,
  creditGranted,
  type CreditCommand,
  type CreditInput,
  type CreditSummary,
} from "./creditContracts.ts";

export interface CreditWorkflowState {
  tenant: string;
  before: CreditSummary | null;
  after: CreditSummary | null;
  command: CreditCommand | null;
  busy: boolean;
  error: string;
  uncertain: boolean;
}
export const emptyCreditState = (): CreditWorkflowState => ({
  tenant: "",
  before: null,
  after: null,
  command: null,
  busy: false,
  error: "",
  uncertain: false,
});
interface API {
  summary: (tenant: string, signal: AbortSignal) => Promise<CreditSummary>;
  create: (input: CreditInput, signal: AbortSignal) => Promise<CreditCommand>;
  dispatch: (command: CreditCommand, signal: AbortSignal) => Promise<CreditCommand>;
  reconcile: (command: CreditCommand, signal: AbortSignal) => Promise<CreditCommand>;
  read: (id: string, signal: AbortSignal) => Promise<CreditCommand>;
}
export function creditFailure(error: unknown): string {
  const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
  if (status === 401 || status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  if (status === 404) return "Chức năng chưa khả dụng hoặc không tìm thấy bản ghi.";
  if (status === 429) return "Đã đạt giới hạn thao tác. Vui lòng chờ trước khi thử lại thủ công.";
  if (status === 400) return "Kiểm tra tenant UUID, số phút và lý do (3–64 ký tự).";
  if (status === 409) return "Trạng thái lệnh đã thay đổi. Đọc lại trạng thái trước khi thao tác.";
  return "Dịch vụ chưa khả dụng. Kết quả ghi có thể chưa xác định; đọc lại trạng thái lệnh, không tạo cấp phát trùng.";
}
export function createCreditWorkflow(
  api: API,
  sink: (s: CreditWorkflowState) => void,
  preview = false,
) {
  let state = emptyCreditState(),
    generation = 0,
    active: AbortController | null = null;
  const emit = (patch: Partial<CreditWorkflowState>) => {
    state = { ...state, ...patch };
    sink(state);
  };
  async function run(
    work: (signal: AbortSignal, current: () => boolean) => Promise<void>,
    write = false,
  ) {
    if (preview || state.busy) throw Error("CREDIT_ACTION_UNAVAILABLE");
    const mine = ++generation,
      controller = new AbortController();
    active = controller;
    const current = () => mine === generation && !controller.signal.aborted;
    emit({ busy: true, error: "" });
    try {
      await work(controller.signal, current);
    } catch (error) {
      if (current()) emit({ error: creditFailure(error), uncertain: write || state.uncertain });
    } finally {
      if (current()) emit({ busy: false });
    }
  }
  async function outcome(command: CreditCommand, signal: AbortSignal, current: () => boolean) {
    if (!current()) return;
    if (command.tenant_id !== state.tenant) throw Error("MISMATCHED_RESPONSE_SCOPE");
    emit({ command, uncertain: false, after: null });
    if (creditGranted(command)) {
      const after = await api.summary(state.tenant, signal);
      if (current()) emit({ after });
    }
  }
  return {
    async lookup(tenant: string) {
      tenant = creditUUID(tenant);
      if (state.command || state.uncertain) throw Error("CREDIT_COMMAND_UNRESOLVED");
      return run(async (signal, current) => {
        emit({ tenant, before: null, after: null });
        const before = await api.summary(tenant, signal);
        if (current()) emit({ before });
      });
    },
    async create(minutes: number, reason: string) {
      if (!state.before || state.command || state.uncertain) throw Error("CREDIT_REVIEW_REQUIRED");
      const input = parseCreditInput({ tenant_id: state.tenant, minutes, reason });
      return run(
        async (signal, current) => outcome(await api.create(input, signal), signal, current),
        true,
      );
    },
    async dispatch(confirmed: boolean) {
      if (!confirmed || state.command?.status !== "draft" || state.uncertain)
        throw Error("CREDIT_CONFIRMATION_REQUIRED");
      const command = state.command;
      return run(
        async (signal, current) => outcome(await api.dispatch(command, signal), signal, current),
        true,
      );
    },
    async reconcile() {
      if (
        !state.command ||
        !["dispatching", "pending_reconciliation"].includes(state.command.status) ||
        state.uncertain
      )
        throw Error("CREDIT_RECONCILE_UNAVAILABLE");
      const command = state.command;
      return run(
        async (signal, current) => outcome(await api.reconcile(command, signal), signal, current),
        true,
      );
    },
    async refresh() {
      if (!state.command) throw Error("CREDIT_COMMAND_REQUIRED");
      const id = state.command.id;
      return run(async (signal, current) => outcome(await api.read(id, signal), signal, current));
    },
    cancel() {
      generation++;
      active?.abort();
      state = emptyCreditState();
      sink(state);
    },
  };
}
