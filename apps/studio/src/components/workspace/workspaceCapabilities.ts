import type { WorkspaceRole } from "../../types";

// Mirrors the Livento-API role grants; never wider. Each entry names its API source.
const grants = {
  // stream-service: create, edit, schedule, complete, cancel sessions.
  "stream.manage": ["owner", "admin"],
  // stream-service: start, ready, go-live, pause, resume, stop, emergency-stop.
  "stream.liveOps": ["owner", "admin", "operator"],
  // ai-connector-service requireAIRuntimeOperator: execution commands, say, interrupt.
  "aiRuntime.operate": ["owner", "admin"],
  // moderation-service requireWriteAccess: queue decisions.
  "moderation.decide": ["owner", "admin", "moderator"],
  // ai-host-service: create and update hosts and configs.
  "aiHost.edit": ["owner", "admin"],
  // ai-host-service: delete a host.
  "aiHost.delete": ["owner"],
  // ai-host-service product routes.
  "product.manage": ["owner", "admin"],
  // platform-connector-service: OAuth, broadcast destinations, comment-relay grants.
  "platform.manage": ["owner", "admin"],
  // ai-connector-service BYOK avatar routes: owner/admin write, operator reads (GET only).
  "avatarConnection.read": ["owner", "admin", "operator"],
  "avatarConnection.write": ["owner", "admin"],
  // Base UI parity (L-032c): every role sees the checkout entry; the API grants any member.
  "billing.checkout": ["owner", "admin", "content", "operator", "moderator", "viewer", "member"],
} as const satisfies Record<string, readonly WorkspaceRole[]>;

export type WorkspaceCapability = keyof typeof grants;

export const WORKSPACE_CAPABILITIES = Object.keys(grants) as WorkspaceCapability[];

export function workspaceCapabilities(
  role: WorkspaceRole | string | undefined,
): ReadonlySet<WorkspaceCapability> {
  return new Set(
    WORKSPACE_CAPABILITIES.filter((capability) =>
      (grants[capability] as readonly string[]).includes(role ?? ""),
    ),
  );
}
