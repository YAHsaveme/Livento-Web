import { workspaces } from "../mockData";
import type { AIRuntimeAvatar, AvatarCatalogItem } from "../types";
import type { ApiTransport } from "./transport";
import { asArray } from "./helpers";

const text = (value: unknown, max: number) =>
  typeof value === "string" && value.length > 0 && value.length <= max ? value : null;

/** Keeps only well-formed rows; a malformed row is dropped rather than shown half-broken. */
export function parseAvatarCatalog(value: unknown): AvatarCatalogItem[] {
  const rows = (value as { avatars?: unknown } | null)?.avatars;
  if (!Array.isArray(rows)) return [];
  const out: AvatarCatalogItem[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const id = text(r.id, 64);
    const slug = text(r.slug, 80);
    const name = text(r.display_name, 120);
    const gender = text(r.gender, 32);
    const language = text(r.language, 32);
    const sample = text(r.sample_line, 1000);
    if (!id || !slug || !name || !gender || !language || !sample) continue;
    if (r.tier !== "standard" && r.tier !== "premium") continue;
    if (typeof r.eligible !== "boolean") continue;
    const thumbnail = typeof r.thumbnail_url === "string" ? r.thumbnail_url : "";
    out.push({
      id,
      slug,
      display_name: name,
      gender,
      language,
      sample_line: sample,
      tier: r.tier,
      eligible: r.eligible,
      // Only an https thumbnail is ever rendered as an image.
      ...(thumbnail.startsWith("https://") ? { thumbnail_url: thumbnail } : {}),
      ...(typeof r.suggested_voice_id === "string" && r.suggested_voice_id
        ? { suggested_voice_id: r.suggested_voice_id }
        : {}),
      ...(typeof r.locked_reason === "string" && r.locked_reason
        ? { locked_reason: r.locked_reason }
        : {}),
    });
  }
  return out;
}

export function createAvatarsApi(transport: ApiTransport) {
  const actions = {
    async listAvatarCatalog(tenantID: string): Promise<AvatarCatalogItem[]> {
      const result = await transport.request<{ avatars: unknown }>(
        `/workspaces/${tenantID}/ai-runtime/avatar-catalog`,
        { mock: { avatars: [] } },
      );
      return parseAvatarCatalog(result);
    },

    async createAIRuntimeAvatar(
      tenantID: string,
      input: {
        ai_host_id: string;
        ai_host_config_id?: string;
        scope?: "half" | "full";
        ref_photo_url?: string;
        voice?: string;
      },
    ): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(`/workspaces/${tenantID}/ai-runtime/avatars/`, {
        method: "POST",
        body: input,
        fallbackOnError: false,
      });
    },

    async listAIRuntimeAvatars(tenantID: string, aiHostID?: string): Promise<AIRuntimeAvatar[]> {
      const query = aiHostID ? `?ai_host_id=${encodeURIComponent(aiHostID)}` : "";
      const result = await transport.request<{ avatars: AIRuntimeAvatar[] }>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${query}`,
        {
          mock: { avatars: [] },
        },
      );
      return asArray(result.avatars);
    },

    async getAIRuntimeAvatar(tenantID: string, avatarID: string): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`,
        {
          fallbackOnError: false,
        },
      );
    },

    async updateAIRuntimeAvatar(
      tenantID: string,
      avatarID: string,
      input: { scope?: "half" | "full"; ref_photo_url?: string; voice?: string },
    ): Promise<AIRuntimeAvatar> {
      return transport.request<AIRuntimeAvatar>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`,
        {
          method: "PUT",
          body: input,
          fallbackOnError: false,
        },
      );
    },

    async deleteAIRuntimeAvatar(tenantID: string, avatarID: string): Promise<void> {
      await transport.request(`/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/`, {
        method: "DELETE",
        fallbackOnError: false,
      });
    },

    async regenerateAIRuntimeAvatarIdle(
      tenantID: string,
      avatarID: string,
    ): Promise<Record<string, unknown>> {
      return transport.request<Record<string, unknown>>(
        `/workspaces/${tenantID}/ai-runtime/avatars/${avatarID}/idle/regenerate`,
        {
          method: "POST",
          fallbackOnError: false,
        },
      );
    },
  };
  return actions;
}
