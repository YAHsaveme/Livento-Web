import {
  creditUUID,
  parseCreditInput,
  creditGranted,
  creditCommandFinished,
  type CreditCommand,
  type CreditInput,
  type CreditSummary,
  type CreditAction,
  type CreditWallet,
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
/** What a command does beyond the plain minute grant; the amount is minutes or units by wallet. */
export interface CreditOptions {
  wallet?: CreditWallet;
  action?: CreditAction;
  trial?: boolean;
  confirm_duplicate_trial?: boolean;
  expires_at?: string;
}
interface API {
  summary: (tenant: string, signal: AbortSignal) => Promise<CreditSummary>;
  create: (input: CreditInput, signal: AbortSignal) => Promise<CreditCommand>;
  dispatch: (command: CreditCommand, signal: AbortSignal) => Promise<CreditCommand>;
  reconcile: (command: CreditCommand, signal: AbortSignal) => Promise<CreditCommand>;
  read: (id: string, signal: AbortSignal) => Promise<CreditCommand>;
}
const scopeChanged =
  "Phản hồi không khớp lệnh đang xem lại nên đã bị bỏ qua. Đọc lại trạng thái lệnh; không tạo cấp phát trùng.";
// Local precondition codes only; backend messages are never rendered.
const localFailures: Record<string, string> = {
  CREDIT_REVIEW_REQUIRED:
    "Đọc số dư của không gian làm việc trước khi tạo nháp; không tạo nháp khi đang có lệnh chưa xác định.",
  CREDIT_CONFIRMATION_REQUIRED: "Đánh dấu xác nhận; chỉ lệnh ở trạng thái nháp mới được gửi cấp.",
  CREDIT_RECONCILE_UNAVAILABLE:
    "Chỉ đối soát lệnh đang gửi hoặc chờ đối soát. Đọc lại trạng thái lệnh trước.",
  CREDIT_COMMAND_REQUIRED:
    "Chưa có lệnh để đọc lại. Tra cứu không gian làm việc và tạo nháp trước.",
  CREDIT_COMMAND_UNRESOLVED:
    "Đang có lệnh chưa xác định. Đọc lại trạng thái lệnh hoặc dùng khôi phục cục bộ trước khi tra cứu lại.",
  CREDIT_SESSION_CHANGED:
    "Phiên quản trị đã thay đổi hoặc hết hạn. Đăng nhập lại rồi đọc lại trạng thái lệnh.",
  CREDIT_ACTION_UNAVAILABLE: "Thao tác đang chạy hoặc bị vô hiệu hóa trong bản xem trước.",
  MISMATCHED_RESPONSE_SCOPE: scopeChanged,
  CREDIT_RESPONSE_SCOPE_CHANGED: scopeChanged,
};
const localFailure = (error: unknown) =>
  error instanceof Error && Object.hasOwn(localFailures, error.message)
    ? localFailures[error.message]
    : undefined;
export function creditActionError(error: unknown): string {
  return (
    localFailure(error) ??
    "Kiểm tra không gian làm việc, số lượng nguyên dương, hạn (nếu có) và lý do từ 3–64 ký tự."
  );
}
export function creditFailure(error: unknown): string {
  const local = localFailure(error);
  if (local) return local;
  const status = error && typeof error === "object" && "status" in error ? Number(error.status) : 0;
  const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
  if (code === "TRIAL_ALREADY_GRANTED")
    return 'Khách này đã được cấp dùng thử trước đó. Nếu vẫn muốn cấp, đánh dấu "Xác nhận cấp dùng thử trùng" rồi tạo lại.';
  if (status === 401 || status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  if (status === 404)
    return "Không tìm thấy không gian làm việc hoặc bản ghi này, hoặc chức năng chưa khả dụng.";
  if (status === 429) return "Đã đạt giới hạn thao tác. Vui lòng chờ trước khi thử lại thủ công.";
  if (status === 400)
    return "Kiểm tra không gian làm việc, số lượng (không vượt giới hạn tối đa) và lý do (3–64 ký tự).";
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
      // A refused trial created nothing, so it leaves no uncertain write behind.
      const refused =
        !!error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "TRIAL_ALREADY_GRANTED";
      if (current())
        emit({ error: creditFailure(error), uncertain: (write && !refused) || state.uncertain });
    } finally {
      if (current()) emit({ busy: false });
    }
  }
  async function outcome(command: CreditCommand, signal: AbortSignal, current: () => boolean) {
    if (!current()) return;
    if (command.tenant_id !== state.tenant) throw Error("MISMATCHED_RESPONSE_SCOPE");
    // A visible command is immutable: only status and timestamps may change.
    const seen = state.command;
    if (
      seen &&
      (
        ["id", "tenant_id", "minutes", "amount_ms", "reason", "wallet", "action", "units"] as const
      ).some((key) => command[key] !== seen[key])
    )
      throw Error("CREDIT_RESPONSE_SCOPE_CHANGED");
    emit({ command, uncertain: false, after: null });
    if (creditGranted(command)) {
      const after = await api.summary(state.tenant, signal);
      if (current()) emit({ after });
    }
  }
  function cancel() {
    generation++;
    active?.abort();
    state = emptyCreditState();
    sink(state);
  }
  return {
    async startNew() {
      if (
        preview ||
        state.busy ||
        state.uncertain ||
        !state.command ||
        !creditCommandFinished(state.command)
      )
        throw Error("CREDIT_COMMAND_UNRESOLVED");
      cancel();
    },
    async lookup(tenant: string) {
      tenant = creditUUID(tenant);
      if (state.command || state.uncertain) throw Error("CREDIT_COMMAND_UNRESOLVED");
      return run(async (signal, current) => {
        emit({ tenant, before: null, after: null });
        const before = await api.summary(tenant, signal);
        if (current()) emit({ before });
      });
    },
    async create(amount: number, reason: string, options: CreditOptions = {}) {
      if (!state.before || state.command || state.uncertain) throw Error("CREDIT_REVIEW_REQUIRED");
      const input = parseCreditInput({
        tenant_id: state.tenant,
        reason,
        ...options,
        ...(options.trial
          ? {}
          : (options.wallet ?? "minutes") === "minutes"
            ? { minutes: amount }
            : { units: amount }),
      });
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
    // Local-only: no network call. The backend reuses the tenant's unresolved command on retry.
    async discardUncertainCreate() {
      if (state.busy || !state.uncertain || state.command) throw Error("CREDIT_COMMAND_UNRESOLVED");
      cancel();
    },
    cancel,
  };
}
