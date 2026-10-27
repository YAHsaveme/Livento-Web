import { avatarAgentPattern, type AvatarForm } from "./avatarContracts.ts";

// Quick add: the admin picks a workspace and pastes a LemonSlice agent id; name and image come from LemonSlice.
export interface LemonSliceAgent {
  agent_id: string;
  name: string;
  image_url: string;
  image_host_allowed: boolean;
}

export function parseLemonSliceAgent(value: unknown): LemonSliceAgent {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_AGENT");
  const v = value as Record<string, unknown>;
  const keys = Object.keys(v).sort().join(",");
  if (
    keys !== "agent_id,image_host_allowed,image_url,name" ||
    typeof v.agent_id !== "string" ||
    !avatarAgentPattern.test(v.agent_id) ||
    typeof v.name !== "string" ||
    v.name.length > 200 ||
    typeof v.image_url !== "string" ||
    v.image_url.length > 2048 ||
    typeof v.image_host_allowed !== "boolean"
  )
    throw new Error("INVALID_AGENT");
  return {
    agent_id: v.agent_id,
    name: v.name,
    image_url: v.image_url,
    image_host_allowed: v.image_host_allowed,
  };
}

// LemonSlice names every new agent "New avatar" until someone renames it: that is not a usable display name.
export const isGenericAgentName = (name: string) =>
  /^\s*(new[\s-]*avatar|untitled|avatar|agent|new[\s-]*agent)?\s*\d*\s*$/i.test(name);

export function quickAvatarName(
  agentName: string,
  workspaceName: string | null,
  workspaceId: string,
): string {
  const named = agentName.trim();
  if (named && !isGenericAgentName(named)) return named.slice(0, 120);
  const owner = (workspaceName ?? "").trim() || workspaceId.slice(0, 8);
  return `Avatar ${owner}`.slice(0, 120);
}

// The slug depends ONLY on the workspace and the agent (never on the editable name): the same agent for the same workspace always collides on the
// server's unique slug (AVATAR_SLUG_TAKEN), so a duplicate is refused even when the avatar list the page can see is incomplete.
// The FULL ids are kept (32 hex of the workspace uuid + 16 hex of the agent id = 55 characters), so two different pairs can never share a slug.
export function quickAvatarSlug(workspaceId: string, agentId: string): string {
  const owner = workspaceId.toLowerCase().replace(/-/g, "");
  const agent = agentId.toLowerCase().replace(/^agent_/, "");
  if (!/^[0-9a-f]{32}$/.test(owner) || !/^[0-9a-f]{16}$/.test(agent))
    throw new Error("INVALID_SLUG_INPUT");
  return `rieng-${owner}-${agent}`;
}

export interface QuickAvatarInput {
  agent: LemonSliceAgent;
  displayName: string;
  gender: "male" | "female";
  workspaceId: string;
}

export function quickAvatarForm(input: QuickAvatarInput): AvatarForm {
  const name = input.displayName.trim();
  return {
    slug: quickAvatarSlug(input.workspaceId, input.agent.agent_id),
    display_name: name,
    gender: input.gender,
    language: "vi",
    kind: "lemonslice_agent",
    provider_ref: input.agent.agent_id,
    suggested_voice_id: "",
    sample_line: `Xin chào, mình là ${name}. Rất vui được đồng hành cùng bạn trong buổi livestream hôm nay.`,
    thumbnail_url: input.agent.image_url,
    tier: "standard",
    sort_order: "100",
    min_plan_code: "",
    owner_tenant_id: input.workspaceId,
    reason: "Cấp avatar riêng",
  };
}
