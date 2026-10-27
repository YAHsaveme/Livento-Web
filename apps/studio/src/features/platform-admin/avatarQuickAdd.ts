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

export function quickAvatarSlug(label: string, agentId: string): string {
  const base = label
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  const head = base && /^[a-z]/.test(base) ? base : `avatar-${base}`.replace(/-+$/g, "");
  return `${head}-${agentId.slice(-6)}`;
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
    slug: quickAvatarSlug(name, input.agent.agent_id),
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
