// Local browser fixture only; uses real Studio components/actions with API doubles.
import React, { useRef, useState } from "react";
import { api, ApiError } from "../../src/api";
import { aiHosts, aiConfigs, streams } from "../../src/mockData";
import { GuidedLiveStudio } from "../../src/components/studio/GuidedLiveStudio";
import { createProjectsActions } from "../../src/features/studio-actions/projects";
import { createRuntimeActions } from "../../src/features/studio-actions/runtime";

const calls: string[] = [];
const noop = () => {};
let stream = { ...streams[0], id: "fixture-seed", tenant_id: "fixture-tenant", status: "draft" };
let preparation: any = null;
let runtime: any = null;
let binding: any = null;
let loseStartResponse = new URL(location.href).searchParams.get("case") === "journey-retry";
const connection = {
  id: "dev-connection",
  tenant_id: "fixture-tenant",
  platform: "facebook",
  external_account_id: "dev-page",
  account_name: "Page dev (fixture)",
  status: "active",
  token_expires_at: "2099-01-01T00:00:00Z",
  facebook_comment_access: { allowed: true, mode: "DEVELOPMENT_TEST" },
};
(window as any).journeyCalls = calls;
api.listPlatformConnections = async (_tenant, platform) =>
  platform === "facebook" ? ([connection] as any) : [];
api.createStream = async (_tenant, body) => {
  calls.push("create");
  stream = { ...stream, ...body, id: "fixture-session" } as any;
  return stream as any;
};
api.updateStream = async (_tenant, _id, body) => {
  if (stream.status !== "draft") throw Error("draft-only update");
  calls.push("save");
  stream = { ...stream, ...body } as any;
  return stream as any;
};
api.getStream = async () => stream as any;
api.createFacebookLiveBinding = async () => {
  calls.push("binding");
  binding = { state: "bound", external_session_id: "fixture-live-009" };
  stream = { ...stream, external_session_id: binding.external_session_id };
  return binding;
};
api.getFacebookLiveBinding = async () => binding;
api.transitionStream = async (_tenant, _id, action) => {
  if (action !== "start") throw Error("unexpected transition " + action);
  calls.push("start");
  // Script-first: the server binds the approved script by itself and the stream becomes ready.
  stream = { ...stream, status: "ready" };
  runtime = {
    id: "fixture-runtime",
    ai_session_id: "rt_fixture_runtime",
    stream_session_id: stream.id,
    status: "active",
    metadata: {
      execution_generation: "g1",
      merchant_binding: {
        generation: "g1",
        runtime_session_id: "rt_fixture_runtime",
        script_set_id: preparation?.id,
        approved_versions: { PRODUCT: "v1" },
      },
    },
  };
  if (loseStartResponse) {
    loseStartResponse = false;
    throw new ApiError("Fixture: start response lost", "NETWORK_ERROR", 503);
  }
  return stream as any;
};
api.getStreamReadiness = async () =>
  ({
    session_id: stream.id,
    status: stream.status,
    preparation_mode: "merchant_preparation_required",
    dependency_ready: stream.status === "ready",
    runtime: {
      status: runtime?.status || "starting",
      merchant_binding_verified: stream.status === "ready",
    },
    platform: {
      platform: "facebook",
      live_bound: Boolean(binding),
      live_binding_state: binding?.state,
    },
    media_ready: false,
    viewer_ready: false,
    evidence_source: "server_verified",
    blockers:
      stream.status === "ready"
        ? ["media_capability_unavailable"]
        : ["merchant_binding_required", "session_not_ready", "media_capability_unavailable"],
  }) as any;
api.getAIRuntimeSession = async () => runtime;
api.getAIRuntimePrepareCheck = async () => {
  calls.push("check");
  return { ok: true, checks: [{ id: "stream_status", ok: true }] };
};
api.mintAIRuntimeMediaSources = async () => ({ sources: [] });
api.startAIRuntimeSession = async () => {
  calls.push("FORBIDDEN-manual-start");
  throw Error("consumer owns runtime");
};
api.startLiveKitEgress = async () => {
  calls.push("FORBIDDEN-egress");
  throw Error("no media capability");
};
api.createMerchantPreparation = async () => {
  calls.push("prepare-content");
  preparation = {
    id: "approved-set",
    product_ids: ["PRODUCT"],
    items: {
      PRODUCT: {
        state: "DRAFT",
        current_version_id: "v1",
        current_version: {
          display_text: "Nội dung thử nghiệm",
          spoken_text: "Nội dung thử nghiệm",
        },
      },
    },
    merchant_scope: { fact_source: "fixture-approved-catalog", product_facts_version: "facts-1" },
  };
  return preparation;
};
api.listProducts = async () =>
  [
    {
      id: "PRODUCT",
      name: "Sản phẩm thử",
      price_vnd: 100000,
      status: "active",
      approved_claims: 1,
      claims: [],
    },
  ] as any;
api.getSessionProducts = async (_tenant: string, sessionID: string) => ({
  session_id: sessionID,
  product_ids: ["PRODUCT"],
  locked: false,
});
api.startMerchantScriptGeneration = async () => {
  calls.push("generate");
  return { status: "running", total: 1, done: 0, products: [] } as any;
};
api.getMerchantScriptGeneration = async () =>
  ({
    status: "succeeded",
    total: 1,
    done: 1,
    products: [{ product_id: "PRODUCT", state: "done" }],
  }) as any;
api.getMerchantPreparation = async () => preparation;
api.submitMerchantPreparation = async () => {
  calls.push("review");
  preparation = {
    ...preparation,
    items: { PRODUCT: { ...preparation.items.PRODUCT, state: "REVIEWABLE" } },
  };
  return preparation;
};
api.approveMerchantPreparation = async () => {
  calls.push("approve");
  preparation = {
    ...preparation,
    items: {
      PRODUCT: { ...preparation.items.PRODUCT, state: "APPROVED", approved_version_id: "v1" },
    },
  };
  return preparation;
};
api.bindMerchantPreparation = async () => {
  calls.push("bind-content");
  stream = { ...stream, status: "ready" };
  return {
    ok: true,
    session_id: "rt_fixture_runtime", // the runtime's own id, as the real receipt carries
    binding: {
      script_set_id: preparation.id,
      products: [
        { product_id: "PRODUCT", approved_version_id: "v1", spoken_text: "Nội dung thử nghiệm" },
      ],
    },
  };
};

export function GuidedFacebookFixture() {
  const [selected, setSelected] = useState(stream);
  const [runtimeSession, setRuntimeSession] = useState(null);
  const [merchantPreparation, setMerchantPreparation] = useState(null);
  const [merchantPreparationBinding, setMerchantPreparationBinding] = useState(null);
  const [busyAction, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const attempt = useRef(null);
  async function runAction(
    _key: string,
    _label: string,
    action: (fx: { toast: (m: string) => void; current: () => boolean }) => Promise<any>,
    onSuccess?: (value: any) => void,
  ) {
    setBusy(_key);
    try {
      const result = await action({ toast: setMessage, current: () => true });
      onSuccess?.(result);
      setMessage("");
      return result;
    } catch (error) {
      setMessage((error as Error).message);
      return undefined;
    } finally {
      setBusy(null);
    }
  }
  const shared: any = {
    runAction,
    activeTenantID: "fixture-tenant",
    selectedStream: selected,
    upsertStream: setSelected,
    setToast: setMessage,
    activeHost: aiHosts[0],
    activeConfig: aiConfigs[0],
    configs: aiConfigs.map((c) => ({ ...c, status: "active" })),
    streams: [selected],
    guidedCreateAttemptRef: attempt,
    setStreams: noop,
    setSelectedStreamID: () => setSelected(stream),
    runtimeSession,
    liveAvatarSession: null,
    setRuntimeSession,
    setRuntimeCatalog: noop,
    setRuntimeMediaSources: noop,
    setLiveAvatarSession: noop,
    setLiveAvatarMediaToken: noop,
    setStreamEvents: noop,
    setLiveKitEgress: noop,
    selectedVoiceProfileID: "",
    refreshProfessionalStudio: async () => {},
    selectedAvatarID: "",
    setMerchantPreparation,
    setMerchantPreparationBinding,
    liveAvatarHealth: null,
  };
  const projects = createProjectsActions(shared);
  const actions = createRuntimeActions(shared);
  const props: any = {
    streams: [selected],
    selectedStream: selected,
    hosts: aiHosts,
    configs: shared.configs,
    activeHost: aiHosts[0],
    runtimeHealth: { ok: true },
    runtimeSession,
    avatars: [],
    runtimeCatalog: null,
    selectedAvatarID: "",
    mediaSources: [],
    liveAvatarHealth: null,
    liveAvatarSession: null,
    liveAvatarMediaToken: null,
    voiceProfiles: [],
    voiceProfilesState: "ready",
    selectedVoiceProfileID: "",
    realtimeEvents: [],
    realtimeState: "disconnected",
    realtimeDetail: "Fixture",
    viewers: {},
    moderationItems: [],
    integrations: [],
    egress: [],
    destinations: [],
    commentRelayGrants: [],
    commentReadiness: null,
    commentRelayIngestURL: "",
    mediaLibrary: [],
    sessionAssets: [],
    snapshotSessionID: selected.id,
    canOperate: true,
    busyAction,
    merchantPreparation,
    merchantPreparationBinding,
    avatarCatalog: [
      {
        id: "00000000-0000-4000-8000-0000000000a1",
        slug: "fixture",
        display_name: "Nhật Anh",
        gender: "male",
        language: "vi",
        sample_line: "Chào cả nhà.",
        tier: "standard",
        suggested_voice_id: "Hải Đăng",
        eligible: true,
      },
    ],
    avatarCatalogStatus: "ready",
    onRetryAvatarCatalog: () => undefined,
    ttsVoices: { voices: [], available: false },
    onCreateGuidedSession: projects.createGuidedSession,
    onSaveProject: projects.saveStudioProject,
    onSaveCast: projects.saveStudioCast,
    onLaunchGuided: projects.launchGuidedStream,
    onStartRuntime: actions.startAIRuntime,
    onConnectAvatar: actions.connectAvatar,
    onCreateMerchantPreparation: actions.createMerchantPreparation,
    onGenerateMerchantScript: actions.generateMerchantScript,
    onCancelMerchantScript: actions.cancelMerchantScriptGeneration,
    onResumeMerchantScript: actions.resumeMerchantScriptGeneration,
    onSubmitMerchantPreparation: actions.submitMerchantPreparation,
    onApproveMerchantPreparation: actions.approveMerchantPreparation,
    onBindMerchantPreparation: actions.bindMerchantPreparation,
  };
  // Unused fixture controls never perform external actions.
  for (const name of [
    "onSelectStream",
    "onRefresh",
    "onDuplicateProject",
    "onUploadMedia",
    "onAttachMedia",
    "onUpdateMedia",
    "onDetachMedia",
    "onPrepareCatalog",
    "onSelectVoiceProfile",
    "onRefreshVoiceProfiles",
    "onCreateVoiceProfile",
    "onDeleteVoiceProfile",
    "onOpenPreview",
    "onLiveAvatarSpeak",
    "onInterruptRuntime",
    "onOpenPlatforms",
    "onOpenHosts",
  ])
    props[name] ??= noop;
  props.onSaveMerchantPreparationDrafts ??= async () => true;
  return (
    <>
      <p role="status">Dữ liệu mô phỏng — kiểm thử Phase B</p>
      {message && <p role="alert">{message}</p>}
      <GuidedLiveStudio {...props} />
    </>
  );
}
