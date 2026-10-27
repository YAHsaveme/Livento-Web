// Local preview only (VITE_P0_PLATFORM_ADMIN_MOCK). In-memory store that answers with the same
// shapes and the same error codes as the real endpoint. Never fetches; synthetic data only.
import {
  AvatarApiError,
  avatarActivationBlocker,
  type Avatar,
  type AvatarDetail,
  type AvatarHistoryEntry,
  type AvatarStatusBody,
  type AvatarWriteBody,
} from "./avatarContracts.ts";
import type { AvatarApi } from "./avatarApi.ts";

const at = (minute: number) => new Date(Date.UTC(2026, 9, 20, 3, minute, 0)).toISOString();
const id = (n: number) => `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const base = (n: number, patch: Partial<Avatar>): Avatar => ({
  id: id(n),
  slug: `kol-${n}`,
  display_name: `KOL mẫu ${n}`,
  gender: "female",
  language: "vi",
  thumbnail_url: `https://assets.livento.test/avatars/kol-${n}.png`,
  kind: "lemonslice_agent",
  provider_ref: `agent_${String(n).padStart(16, "a")}`,
  suggested_voice_id: null,
  sample_line: "Xin chào cả nhà, mình là KOL của buổi live hôm nay.",
  tier: "standard",
  status: "active",
  sort_order: n * 10,
  min_plan_code: null,
  owner_tenant_id: null,
  created_at: at(0),
  updated_at: at(n),
  ...patch,
});
export const mockAvatarSeed = (): Avatar[] => [
  base(1, {
    slug: "nhat-anh",
    display_name: "Nhật Anh",
    gender: "male",
    suggested_voice_id: "hai-dang",
  }),
  base(2, { slug: "mai-linh", display_name: "Mai Linh", tier: "premium", min_plan_code: "growth" }),
  base(3, {
    slug: "english-host",
    display_name: "Emily",
    language: "en",
    status: "hidden",
    thumbnail_url: null,
  }),
  base(4, {
    slug: "thu-ha",
    display_name: "Thu Hà",
    status: "hidden",
    thumbnail_url: null,
  }),
  base(5, {
    slug: "old-kol",
    display_name: "KOL cũ",
    status: "retired",
    gender: "male",
  }),
];
const knownPlans = new Set(["starter", "growth", "pro"]);
export const mockKnownOwner = "2734ae9b-656b-4f77-85cc-9839124fc161";
export const mockAgentID = "agent_0123456789abcdef";
const knownOwners = new Set([mockKnownOwner]);

export function createMockAvatarApi(seed: Avatar[] = mockAvatarSeed()): AvatarApi {
  const rows = new Map(seed.map((a) => [a.id, a]));
  const referencedAvatarIDs = new Set([id(1), id(5)]);
  const history = new Map<string, AvatarHistoryEntry[]>();
  let tick = 100;
  const note = (aid: string, action: AvatarHistoryEntry["action"], reason: string) =>
    history.set(aid, [
      { action, operator: "quan-tri-mau", reason, created_at: at(tick) },
      ...(history.get(aid) ?? []),
    ]);
  const must = (aid: string) => {
    const row = rows.get(aid);
    if (!row) throw new AvatarApiError(404, "AVATAR_NOT_FOUND");
    return row;
  };
  const check = (body: AvatarWriteBody, current?: Avatar) => {
    if (body.min_plan_code && !knownPlans.has(body.min_plan_code))
      throw new AvatarApiError(400, "AVATAR_PLAN_UNKNOWN");
    if (
      current &&
      referencedAvatarIDs.has(current.id) &&
      (body.kind !== current.kind || body.provider_ref !== current.provider_ref)
    )
      throw new AvatarApiError(409, "AVATAR_REFERENCED_IMMUTABLE");
  };
  const stamp = () => at(++tick);
  const tooMany = () => [...rows.values()].filter((a) => a.status === "active").length;
  return {
    async lookupAgent(agentId) {
      if (agentId !== mockAgentID) throw new AvatarApiError(404, "AVATAR_AGENT_NOT_FOUND");
      return {
        agent_id: agentId,
        name: "New avatar",
        image_url: "https://assets.livento.test/avatars/new-agent.png",
        image_host_allowed: true,
      };
    },
    async workspaces(_signal, search = "") {
      const all = [{ id: mockKnownOwner, name: "ROMAN", customers: 1 }];
      return all.filter((w) => w.name.toLowerCase().includes(search.trim().toLowerCase()));
    },
    async list(_signal, status = "") {
      const statuses =
        status === "active"
          ? ["active"]
          : status === "hidden"
            ? ["hidden"]
            : status === "retired"
              ? ["retired"]
              : status === "all"
                ? ["active", "hidden", "retired"]
                : ["active", "hidden"];
      return [...rows.values()].filter((a) => statuses.includes(a.status)).map((a) => ({ ...a }));
    },
    async read(aid): Promise<AvatarDetail> {
      return { avatar: { ...must(aid) }, history: history.get(aid) ?? [] };
    },
    async create(body) {
      if ([...rows.values()].some((a) => a.slug === body.slug))
        throw new AvatarApiError(409, "AVATAR_SLUG_TAKEN");
      check(body);
      if (body.owner_tenant_id && !knownOwners.has(body.owner_tenant_id))
        throw new AvatarApiError(400, "AVATAR_INVALID", {
          owner_tenant_id: "AVATAR_OWNER_UNKNOWN",
        });
      const n = rows.size + 1;
      const row: Avatar = {
        ...base(n, {}),
        id: id(n + 100),
        slug: body.slug ?? `kol-${n}`,
        display_name: body.display_name,
        gender: body.gender as Avatar["gender"],
        language: body.language as Avatar["language"],
        thumbnail_url: body.thumbnail_url,
        kind: body.kind as Avatar["kind"],
        provider_ref: body.provider_ref,
        suggested_voice_id: body.suggested_voice_id,
        sample_line: body.sample_line,
        tier: body.tier as Avatar["tier"],
        status: "hidden",
        sort_order: body.sort_order,
        min_plan_code: body.min_plan_code,
        owner_tenant_id: body.owner_tenant_id ?? null,
        created_at: stamp(),
        updated_at: at(tick),
      };
      rows.set(row.id, row);
      note(row.id, "create", body.reason);
      return { ...row };
    },
    async update(aid, body) {
      const row = must(aid);
      if (row.updated_at !== body.expected_updated_at)
        throw new AvatarApiError(409, "AVATAR_CHANGED");
      check(body, row);
      const next: Avatar = {
        ...row,
        display_name: body.display_name,
        gender: body.gender as Avatar["gender"],
        language: body.language as Avatar["language"],
        thumbnail_url: body.thumbnail_url,
        kind: body.kind as Avatar["kind"],
        provider_ref: body.provider_ref,
        suggested_voice_id: body.suggested_voice_id,
        sample_line: body.sample_line,
        tier: body.tier as Avatar["tier"],
        sort_order: body.sort_order,
        min_plan_code: body.min_plan_code,
        updated_at: stamp(),
      };
      rows.set(aid, next);
      note(aid, "update", body.reason);
      return { ...next };
    },
    async setStatus(aid, body: AvatarStatusBody) {
      const row = must(aid);
      if (row.updated_at !== body.expected_updated_at)
        throw new AvatarApiError(409, "AVATAR_CHANGED");
      if (body.status === row.status) throw new AvatarApiError(409, "AVATAR_STATUS_UNCHANGED");
      if (body.status === "active" && avatarActivationBlocker(row))
        throw new AvatarApiError(400, "AVATAR_INVALID", {
          thumbnail_url: "AVATAR_THUMBNAIL_REQUIRED_TO_ACTIVATE",
        });
      if (row.status === "active" && body.status !== "active" && tooMany() <= 1)
        throw new AvatarApiError(409, "AVATAR_LAST_ACTIVE");
      const next = { ...row, status: body.status, updated_at: stamp() };
      rows.set(aid, next);
      note(aid, "status", body.reason);
      return { ...next };
    },
  };
}
