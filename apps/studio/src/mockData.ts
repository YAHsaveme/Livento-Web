import type {
  AIHost,
  AIHostConfig,
  ActivityEvent,
  AnalyticsBreakdownItem,
  AnalyticsCostReport,
  AnalyticsLatencyReport,
  AnalyticsOverview,
  AnalyticsTimeSeries,
  AnalyticsViewerReport,
  Artifact,
  BackendModule,
  BudgetSummary,
  LiveMetric,
  ModerationQueueItem,
  PlatformCapabilities,
  PlatformIntegrationStatus,
  StatusEvent,
  StreamSession,
  Workspace,
  WorkspaceMember,
} from "./types";
import studioDemoVideo from "../assets/livento-hero-demo-loop.mp4";

export const defaultTenantID = "tenant-demo-001";
export const defaultUserID = "operator-demo-001";
export const defaultSessionID = "session-demo-live-001";

export const modules: BackendModule[] = [
  {
    key: "command",
    label: "Trung tâm điều phối",
    description:
      "Tổng quan các phiên livestream, việc cần xử lý và tình hình hoạt động trong ngày.",
    readiness: 92,
    risk: "low",
    endpoints: ["/healthz", "/readyz"],
  },
  {
    key: "live-studio",
    label: "Live Studio",
    description:
      "Xem người dẫn AI, điều hành phiên, theo dõi khách xem, bình luận, kiểm duyệt và các kênh phát tại một nơi.",
    readiness: 90,
    risk: "high",
    endpoints: [
      "/api/v1/workspaces/{tenantID}/ai-runtime/sessions/{sessionID}/",
      "/api/v1/realtime/workspaces/{tenantID}/streams/{sessionID}/events",
      "/api/v1/workspaces/{tenantID}/streams/{sessionID}/livekit/egress",
    ],
  },
  {
    key: "workspace",
    label: "Không gian làm việc và đội ngũ",
    description: "Quản lý tài khoản, nhóm làm việc, thành viên và quyền sử dụng.",
    readiness: 86,
    risk: "medium",
    endpoints: ["/api/v1/auth/login", "/api/v1/tenants/workspaces/"],
  },
  {
    key: "ai-host",
    label: "Người dẫn AI",
    description: "Quản lý diện mạo, giọng nói, phong cách tư vấn và nội dung của người dẫn AI.",
    readiness: 88,
    risk: "medium",
    endpoints: ["/api/v1/workspaces/{tenantID}/ai-hosts/"],
  },
  {
    key: "products",
    label: "Sản phẩm",
    description:
      "Thêm sản phẩm, giá, tồn kho và các thông tin người dẫn AI được phép nói. AI chỉ dùng thông tin bạn đã duyệt.",
    readiness: 80,
    risk: "medium",
    endpoints: ["/api/v1/workspaces/{tenantID}/products/"],
  },
  {
    key: "media-orders",
    label: "Đặt ảnh và video",
    description: "Đặt ảnh, video làm thủ công, theo dõi đơn, tải kết quả và yêu cầu sửa lỗi.",
    readiness: 80,
    risk: "low",
    endpoints: ["/api/v1/workspaces/{tenantID}/media-orders"],
  },
  {
    key: "stream",
    label: "Điều khiển trực tiếp",
    description:
      "Điều phối vòng đời: nháp, chuẩn bị, sẵn sàng, đang trực tiếp, tạm dừng và kết thúc khẩn cấp.",
    readiness: 90,
    risk: "high",
    endpoints: ["/api/v1/workspaces/{tenantID}/streams/"],
  },
  {
    key: "platform",
    label: "Nền tảng livestream",
    description: "Kết nối trang Facebook để phát live. Các kênh khác sẽ được bổ sung sau.",
    readiness: 84,
    risk: "high",
    endpoints: [
      "/api/v1/workspaces/{tenantID}/platforms/catalog",
      "/api/v1/platforms/{platform}/livestream/events",
      "/api/v1/workspaces/{tenantID}/platforms/{platform}/integration-readiness",
    ],
  },
  {
    key: "moderation",
    label: "Bình luận cần duyệt",
    description:
      "Đánh giá quy tắc, hàng đợi kiểm duyệt, quyết định duyệt hoặc chặn và lịch sử truy vết nội dung nhạy cảm.",
    readiness: 91,
    risk: "high",
    endpoints: [
      "/api/v1/workspaces/{tenantID}/moderation/evaluate",
      "/api/v1/workspaces/{tenantID}/moderation/queue/",
    ],
  },
  {
    key: "assets",
    label: "Hình ảnh và video",
    description: "Quản lý ảnh bìa, video, lớp phủ, khu trưng bày sản phẩm và nội dung đã tạo.",
    readiness: 79,
    risk: "medium",
    endpoints: [
      "/api/v1/workspaces/{tenantID}/generation-jobs/{jobID}/artifacts",
      "/api/v1/workspaces/{tenantID}/streams/{sessionID}/assets/",
    ],
  },
  {
    key: "realtime",
    label: "Hoạt động phiên",
    description: "Theo dõi cập nhật mới nhất và lịch sử hoạt động của từng phiên phát.",
    readiness: 82,
    risk: "medium",
    endpoints: [
      "/api/v1/realtime/workspaces/{tenantID}/events",
      "/api/v1/workspaces/{tenantID}/streams/{sessionID}/events",
    ],
  },
  {
    key: "usage",
    label: "Số dư & sử dụng",
    description: "Xem số dư, nạp thêm và theo dõi số đã dùng.",
    readiness: 94,
    risk: "medium",
    endpoints: [
      "/api/v1/workspaces/{tenantID}/budget/summary",
      "/api/v1/workspaces/{tenantID}/budget/policy",
    ],
  },
  {
    key: "analytics",
    label: "Phân tích hiệu quả",
    description: "Tổng hợp người xem, tương tác, hiệu quả người dẫn AI, kiểm duyệt và mức sử dụng.",
    readiness: 93,
    risk: "medium",
    endpoints: [
      "/api/v1/workspaces/{tenantID}/analytics/overview",
      "/api/v1/workspaces/{tenantID}/analytics/timeseries",
      "/api/v1/workspaces/{tenantID}/analytics/viewers",
      "/api/v1/workspaces/{tenantID}/analytics/latency",
      "/api/v1/workspaces/{tenantID}/analytics/cost",
    ],
  },
  {
    key: "audit",
    label: "Hoạt động phiên",
    description: "Lưu lại các thao tác quan trọng để đội ngũ dễ kiểm tra và đối chiếu.",
    readiness: 74,
    risk: "medium",
    endpoints: ["/audit-service/healthz"],
  },
];

export const metrics: LiveMetric[] = [
  { label: "Phản hồi AI qua kiểm duyệt", value: "94%", change: "+8,2% tuần này", tone: "good" },
  {
    label: "Tốc độ phản hồi",
    value: "0,4 giây",
    change: "Dữ liệu trực tiếp ổn định",
    tone: "info",
  },
  { label: "Chi phí trực tiếp", value: "$0.41/phút", change: "Dưới ngưỡng", tone: "good" },
  { label: "Hàng đợi kiểm duyệt", value: "7", change: "2 mục rủi ro cao", tone: "warn" },
];

const emptyCapabilities: PlatformCapabilities = {
  oauth: false,
  create_live: false,
  rtmp_publish: false,
  live_chat_read: false,
  live_chat_write: false,
  webhooks: false,
  viewer_metrics: false,
  commerce: false,
  content_publishing: false,
};

function mockPlatform(
  id: PlatformIntegrationStatus["platform"]["id"],
  name: string,
  category: string,
  accessLevel: PlatformIntegrationStatus["platform"]["access_level"],
  state: PlatformIntegrationStatus["state"],
  capabilities: Partial<PlatformCapabilities>,
  notes: string,
  modes: string[] = ["official_oauth", "manual_rtmp"],
): PlatformIntegrationStatus {
  return {
    platform: {
      id,
      name,
      category,
      access_level: accessLevel,
      connection_modes: modes,
      capabilities: { ...emptyCapabilities, ...capabilities },
      notes: [notes],
    },
    state,
    configured: state === "connected" || state === "ready_to_connect",
    partner_approved: !["partner_approval", "app_review"].includes(accessLevel),
    rtmp_enabled: capabilities.rtmp_publish === true && state !== "requires_partner_approval",
    webhook_configured: capabilities.webhooks === true && state === "connected",
    connection_count: state === "connected" ? 1 : 0,
    active_connection_count: state === "connected" ? 1 : 0,
    oauth_adapter_available: ["tiktok", "tiktok_shop", "youtube", "facebook", "twitch"].includes(
      id,
    ),
    live_control_available: false,
    required_actions: state === "connected" ? [] : [notes],
  };
}

export const platformIntegrations: PlatformIntegrationStatus[] = [
  mockPlatform(
    "tiktok",
    "TikTok",
    "social_commerce",
    "partner_approval",
    "requires_partner_approval",
    { oauth: true, rtmp_publish: true, webhooks: true, commerce: true, content_publishing: true },
    "Đăng ký quyền LIVE hoặc cung cấp RTMP chính thức.",
  ),
  mockPlatform(
    "tiktok_shop",
    "TikTok Shop",
    "commerce",
    "partner_approval",
    "requires_partner_approval",
    { oauth: true, webhooks: true, commerce: true },
    "Kết nối cửa hàng trước khi bật đồng bộ sản phẩm và đơn hàng; quyền này tách biệt với TikTok LIVE.",
  ),
  mockPlatform(
    "youtube",
    "YouTube",
    "video",
    "public_api",
    "implementation_pending",
    {
      oauth: true,
      create_live: true,
      rtmp_publish: true,
      live_chat_read: true,
      live_chat_write: true,
      webhooks: true,
      viewer_metrics: true,
      content_publishing: true,
    },
    "Kết nối YouTube đang được chuẩn bị. LIVENTO sẽ thông báo khi có thể kết nối trực tiếp.",
  ),
  mockPlatform(
    "facebook",
    "Facebook",
    "social",
    "app_review",
    "missing_credentials",
    {
      oauth: true,
      create_live: true,
      rtmp_publish: true,
      live_chat_read: true,
      webhooks: true,
      viewer_metrics: true,
    },
    "Cần hoàn tất quyền truy cập ứng dụng Meta trước khi kết nối.",
  ),
  mockPlatform(
    "instagram",
    "Instagram",
    "social",
    "manual_rtmp",
    "manual_setup",
    { oauth: true, rtmp_publish: true, webhooks: true, viewer_metrics: true },
    "Dùng thông tin phát trực tiếp do Instagram Live Producer cung cấp cho tài khoản đủ điều kiện.",
  ),
  mockPlatform(
    "twitch",
    "Twitch",
    "gaming",
    "public_api",
    "implementation_pending",
    {
      oauth: true,
      rtmp_publish: true,
      live_chat_read: true,
      live_chat_write: true,
      webhooks: true,
      viewer_metrics: true,
    },
    "Kết nối Twitch đang được chuẩn bị.",
  ),
  mockPlatform(
    "shopee",
    "Shopee Live",
    "commerce",
    "partner_approval",
    "requires_partner_approval",
    { oauth: true, rtmp_publish: true, webhooks: true, commerce: true },
    "Xin quyền Shopee Live theo thị trường.",
  ),
  mockPlatform(
    "lazada",
    "Lazada Live",
    "commerce",
    "partner_approval",
    "requires_partner_approval",
    { oauth: true, rtmp_publish: true, webhooks: true, commerce: true, content_publishing: true },
    "Xin quyền LazLive bên cạnh LazOP seller API.",
  ),
  mockPlatform(
    "zalo",
    "Hotline",
    "messaging",
    "public_api_limited",
    "implementation_pending",
    {
      oauth: true,
      live_chat_read: true,
      live_chat_write: true,
      webhooks: true,
      content_publishing: true,
    },
    "Gọi Hotline 0965258279 để được đội LIVENTO hỗ trợ kết nối và vận hành.",
  ),
  mockPlatform(
    "x",
    "X",
    "social",
    "partner_approval",
    "requires_partner_approval",
    { oauth: true, rtmp_publish: true, webhooks: true },
    "Media Studio Live cần quyền đối tác.",
  ),
  mockPlatform(
    "linkedin",
    "LinkedIn Live",
    "professional",
    "partner_approval",
    "requires_partner_approval",
    { oauth: true, create_live: true, rtmp_publish: true, webhooks: true, viewer_metrics: true },
    "Đăng ký LinkedIn Live Video API.",
  ),
  mockPlatform(
    "kick",
    "Kick",
    "gaming",
    "public_api_limited",
    "implementation_pending",
    {
      oauth: true,
      rtmp_publish: true,
      live_chat_read: true,
      live_chat_write: true,
      webhooks: true,
      viewer_metrics: true,
    },
    "Kết nối Kick đang được chuẩn bị.",
  ),
  mockPlatform(
    "custom",
    "Nền tảng tùy chỉnh",
    "custom",
    "custom",
    "manual_setup",
    {
      rtmp_publish: true,
      live_chat_read: true,
      webhooks: true,
      viewer_metrics: true,
      commerce: true,
    },
    "Nhập thông tin phát trực tiếp chính thức do nền tảng cung cấp.",
    ["canonical_webhook", "signed_webhook", "manual_rtmp"],
  ),
];

export const analyticsOverview: AnalyticsOverview = {
  from: "2026-07-04T00:00:00Z",
  to: "2026-07-11T00:00:00Z",
  streams_started: 18,
  streams_completed: 16,
  streams_failed: 1,
  engagements: 12840,
  unique_viewers: 3762,
  ai_requests: 2180,
  ai_failures: 27,
  input_tokens: 842000,
  output_tokens: 396000,
  gpu_seconds: 18420,
  moderation_flags: 73,
};

export const analyticsTimeSeries: AnalyticsTimeSeries = {
  metric: "engagements",
  interval: "day",
  points: [
    { timestamp: "2026-07-05T00:00:00Z", value: 1210 },
    { timestamp: "2026-07-06T00:00:00Z", value: 1640 },
    { timestamp: "2026-07-07T00:00:00Z", value: 1380 },
    { timestamp: "2026-07-08T00:00:00Z", value: 1920 },
    { timestamp: "2026-07-09T00:00:00Z", value: 2140 },
    { timestamp: "2026-07-10T00:00:00Z", value: 2460 },
    { timestamp: "2026-07-11T00:00:00Z", value: 2090 },
  ],
};

export const analyticsUsage: AnalyticsBreakdownItem[] = [
  { key: "tokens", quantity: 1238000, events: 2180 },
  { key: "gpu_seconds", quantity: 18420, events: 1140 },
  { key: "tts_seconds", quantity: 9680, events: 1730 },
];

export const analyticsPlatforms: AnalyticsBreakdownItem[] = [
  { key: "tiktok", quantity: 10120, events: 10120 },
  { key: "youtube", quantity: 1880, events: 1880 },
  { key: "facebook", quantity: 840, events: 840 },
];

export const analyticsViewers: AnalyticsViewerReport = {
  from: "2026-07-11T11:00:00Z",
  to: "2026-07-11T12:00:00Z",
  interval: "5m",
  session_id: defaultSessionID,
  platform: "tiktok",
  source: "platform_snapshot",
  summary: {
    latest_viewers: 1248,
    peak_viewers: 1986,
    average_viewers: 1134.6,
    sample_count: 12,
    latest_at: "2026-07-11T11:55:00Z",
  },
  points: [
    {
      timestamp: "2026-07-11T11:45:00Z",
      latest_viewers: 1080,
      peak_viewers: 1124,
      average_viewers: 1052,
      sample_count: 3,
    },
    {
      timestamp: "2026-07-11T11:50:00Z",
      latest_viewers: 1195,
      peak_viewers: 1210,
      average_viewers: 1168,
      sample_count: 3,
    },
    {
      timestamp: "2026-07-11T11:55:00Z",
      latest_viewers: 1248,
      peak_viewers: 1290,
      average_viewers: 1224,
      sample_count: 3,
    },
  ],
};

export const analyticsLatency: AnalyticsLatencyReport = {
  from: analyticsOverview.from,
  to: analyticsOverview.to,
  interval: "hour",
  session_id: defaultSessionID,
  model_id: "livento-live-v1",
  scope: "ai",
  unit: "milliseconds",
  summary: {
    sample_count: 2180,
    average_ms: 286,
    p50_ms: 241,
    p90_ms: 356,
    p95_ms: 418,
    p99_ms: 692,
    max_ms: 1284,
  },
  points: [],
};

export const analyticsCost: AnalyticsCostReport = {
  from: analyticsOverview.from,
  to: analyticsOverview.to,
  interval: "day",
  session_id: defaultSessionID,
  group_by: "provider",
  summary: {
    total_cost_usd: "54.280000",
    average_cost_per_event_usd: "0.024899",
    event_count: 2180,
    currency: "USD",
    pricing_basis: "provider_reported",
  },
  points: [
    {
      timestamp: "2026-07-09T00:00:00Z",
      cost_usd: "14.420000",
      cumulative_cost_usd: "14.420000",
      event_count: 610,
    },
    {
      timestamp: "2026-07-10T00:00:00Z",
      cost_usd: "18.730000",
      cumulative_cost_usd: "33.150000",
      event_count: 742,
    },
    {
      timestamp: "2026-07-11T00:00:00Z",
      cost_usd: "21.130000",
      cumulative_cost_usd: "54.280000",
      event_count: 828,
    },
  ],
  breakdown: [
    { key: "openai", cost_usd: "33.840000", event_count: 1420, percentage: 62.34 },
    { key: "livekit", cost_usd: "12.170000", event_count: 490, percentage: 22.42 },
    { key: "tts-provider", cost_usd: "8.270000", event_count: 270, percentage: 15.24 },
  ],
};

export const budgetSummary: BudgetSummary = {
  policy: {
    tenant_id: defaultTenantID,
    enabled: true,
    currency: "USD",
    monthly_limit_usd: "100.000000",
    downgrade_threshold_bps: 8000,
    lock_threshold_bps: 10000,
    reservation_ttl_seconds: 900,
    downgrade_profile: {
      disable_video: true,
      disable_images: true,
      disable_frames: true,
      max_resolution: "720p",
      max_frame_rate: 15,
      preserve_text: true,
      preserve_audio: true,
    },
    version: 1,
    created_at: "2026-07-01T00:00:00Z",
    updated_at: "2026-07-10T13:10:00Z",
  },
  snapshot: {
    period_start: "2026-07-01T00:00:00Z",
    period_end: "2026-08-01T00:00:00Z",
    actual_cost_usd: "54.280000",
    reserved_cost_usd: "3.920000",
    evaluated_at: "2026-07-10T13:10:00Z",
  },
  current_action: "allow",
  current_reason: "within_budget",
  used_cost_usd: "58.200000",
  remaining_cost_usd: "41.800000",
  utilization_bps: 5820,
};

export const workspaces: Workspace[] = [
  {
    id: defaultTenantID,
    name: "Phòng thử nghiệm bán lẻ LIVENTO",
    slug: "livento-retail-lab",
    created_by: defaultUserID,
    created_at: "2026-07-10T01:00:00Z",
  },
  {
    id: "tenant-fashion-002",
    name: "Thời trang khuyến mãi nhanh",
    slug: "fashion-flash-sale",
    created_by: defaultUserID,
    created_at: "2026-07-09T11:20:00Z",
  },
];

export const members: WorkspaceMember[] = [
  {
    id: "member-001",
    tenant_id: defaultTenantID,
    user_id: "owner-001",
    email: "owner@livento.vn",
    full_name: "Chủ không gian làm việc",
    is_active: true,
    role: "owner",
    joined_at: "2026-07-01T09:00:00Z",
  },
  {
    id: "member-002",
    tenant_id: defaultTenantID,
    user_id: "operator-002",
    email: "operator@livento.vn",
    full_name: "Điều phối viên",
    is_active: true,
    role: "admin",
    joined_at: "2026-07-04T12:00:00Z",
  },
  {
    id: "member-003",
    tenant_id: defaultTenantID,
    user_id: "qa-003",
    email: "qa@livento.vn",
    full_name: "Kiểm duyệt viên",
    is_active: true,
    role: "member",
    joined_at: "2026-07-08T14:00:00Z",
  },
];

export const aiHosts: AIHost[] = [
  {
    id: "host-mai-001",
    tenant_id: defaultTenantID,
    name: "Graham LIVENTO",
    description:
      "Người dẫn AI nam phong thái chuyên nghiệp, phù hợp tư vấn bất động sản và các sản phẩm giá trị cao.",
    created_at: "2026-07-02T09:00:00Z",
  },
  {
    id: "host-minh-002",
    tenant_id: defaultTenantID,
    name: "Minh Tech",
    description:
      "Nhân vật tư vấn sản phẩm công nghệ, nói chắc, nhiều dữ kiện và ưu tiên câu trả lời có nguồn từ hệ thống lõi.",
    created_at: "2026-07-05T10:00:00Z",
  },
];

export const aiConfigs: AIHostConfig[] = [
  {
    id: "cfg-mai-v3",
    ai_host_id: "host-mai-001",
    tenant_id: defaultTenantID,
    version: 3,
    status: "active",
    media_profile: {
      style_preset: "demo sản phẩm",
      resolution: "1080p",
      frame_count: 240,
      voice_provider: "openai",
      voice_id: "vi-female-bright",
      audio_settings: { background_music: true, volume_level: 72 },
    },
    prompt_config: {
      system_prompt:
        "Bạn là người dẫn AI livestream bán hàng. Luôn dùng thông tin sản phẩm, tồn kho, giá và chính sách đã được hệ thống cung cấp trước khi trả lời.",
      max_duration_sec: 180,
      banned_keywords: ["cam kết chữa khỏi", "giá rẻ nhất thị trường", "bảo đảm lợi nhuận"],
    },
    created_by: defaultUserID,
    created_at: "2026-07-09T18:00:00Z",
  },
  {
    id: "cfg-minh-v1",
    ai_host_id: "host-minh-002",
    tenant_id: defaultTenantID,
    version: 1,
    status: "active",
    media_profile: {
      style_preset: "tư vấn công nghệ",
      resolution: "1080p",
      frame_count: 240,
      voice_provider: "openai",
      voice_id: "vi-male-clear",
      audio_settings: { background_music: true, volume_level: 68 },
    },
    prompt_config: {
      system_prompt:
        "Bạn là người dẫn AI đồng dẫn, chỉ sử dụng thông tin sản phẩm và chính sách đã được duyệt trong hệ thống.",
      max_duration_sec: 180,
      banned_keywords: ["cam kết tuyệt đối", "không có rủi ro", "bảo đảm lợi nhuận"],
    },
    created_by: defaultUserID,
    created_at: "2026-07-09T18:05:00Z",
  },
];

export const streams: StreamSession[] = [
  {
    id: defaultSessionID,
    tenant_id: defaultTenantID,
    ai_host_id: "host-mai-001",
    ai_host_config_id: "cfg-mai-v3",
    title: "Facebook chăm sóc da buổi tối",
    description:
      "Phiên trực tiếp thử nghiệm bộ chuyển đổi bình luận Facebook sang cấu trúc dữ liệu AI.",
    platform: "facebook",
    platform_account_id: "fb-page-main",
    status: "live",
    auto_start: false,
    priority: 85,
    scheduled_start_at: "2026-07-10T13:00:00Z",
    actual_start_at: "2026-07-10T13:02:00Z",
    metadata: { campaign_id: "skincare-night", budget_per_minute_usd: 0.55 },
  },
  {
    id: "session-demo-ready-002",
    tenant_id: defaultTenantID,
    ai_host_id: "host-minh-002",
    ai_host_config_id: "cfg-minh-v1",
    title: "Facebook hỏi đáp sản phẩm",
    platform: "facebook",
    platform_account_id: "fb-page-demo",
    status: "ready",
    auto_start: true,
    priority: 62,
    scheduled_start_at: "2026-07-10T16:30:00Z",
  },
];

export const streamEvents: StatusEvent[] = [
  {
    id: "evt-001",
    tenant_id: defaultTenantID,
    session_id: defaultSessionID,
    to_status: "draft",
    reason: "Điều phối viên tạo phiên trực tiếp",
    occurred_at: "2026-07-10T12:50:00Z",
  },
  {
    id: "evt-002",
    tenant_id: defaultTenantID,
    session_id: defaultSessionID,
    from_status: "draft",
    to_status: "preparing",
    reason: "Chuẩn bị tài sản và lời dẫn",
    occurred_at: "2026-07-10T12:55:00Z",
  },
  {
    id: "evt-003",
    tenant_id: defaultTenantID,
    session_id: defaultSessionID,
    from_status: "preparing",
    to_status: "ready",
    reason: "Phòng LiveKit đã sẵn sàng",
    occurred_at: "2026-07-10T13:00:00Z",
  },
  {
    id: "evt-004",
    tenant_id: defaultTenantID,
    session_id: defaultSessionID,
    from_status: "ready",
    to_status: "live",
    reason: "Điều phối viên bắt đầu phát trực tiếp",
    occurred_at: "2026-07-10T13:02:00Z",
  },
];

export const moderationItems: ModerationQueueItem[] = [
  {
    id: "mod-001",
    tenant_id: defaultTenantID,
    session_id: defaultSessionID,
    platform: "facebook",
    source_type: "chat_message",
    subject_type: "product_claim",
    author_username: "viewer_mai",
    content_text: "Sản phẩm này có chữa khỏi nám hoàn toàn không?",
    content_language: "vi",
    categories: ["claim chính sách", "hàng hóa cần kiểm soát"],
    severity: "high",
    priority: 91,
    status: "in_review",
    risk_score: 0.87,
    policy_reason: "Cần tránh claim y tế chưa được kiểm chứng.",
    created_at: "2026-07-10T13:05:00Z",
  },
  {
    id: "mod-002",
    tenant_id: defaultTenantID,
    session_id: defaultSessionID,
    platform: "facebook",
    source_type: "ai_output",
    subject_type: "reply",
    author_username: "LIVENTO AI",
    content_text: "Mình sẽ kiểm tra tồn kho và khuyến mãi hiện tại trước khi trả lời bạn nhé.",
    content_language: "vi",
    categories: ["phản hồi an toàn"],
    severity: "low",
    priority: 35,
    status: "approved",
    risk_score: 0.12,
    policy_reason: "Không có claim nhạy cảm.",
    created_at: "2026-07-10T13:07:00Z",
  },
];

export const artifacts: Artifact[] = [
  {
    id: "artifact-thumb-001",
    tenant_id: defaultTenantID,
    job_id: "job-media-001",
    type: "thumbnail",
    url: "/assets/livento-ai-host.svg",
    status: "ready",
    format: "svg",
    created_at: "2026-07-10T12:52:00Z",
  },
  {
    id: "artifact-script-001",
    tenant_id: defaultTenantID,
    job_id: "job-media-001",
    type: "text",
    url: "#",
    status: "ready",
    format: "json",
    created_at: "2026-07-10T12:53:00Z",
  },
  {
    id: "artifact-video-001",
    tenant_id: defaultTenantID,
    job_id: "job-media-002",
    type: "video",
    url: studioDemoVideo,
    status: "ready",
    format: "mp4",
    metadata: { file_name: "Video dự án mẫu.mp4", source: "studio_demo" },
    created_at: "2026-07-10T13:01:00Z",
  },
];

export const activityEvents: ActivityEvent[] = [
  {
    id: "act-001",
    at: "13:09",
    title: "Bộ định tuyến nền tảng đã xử lý",
    detail: "Bình luận TikTok đã được chuẩn hóa theo cấu trúc chung và gửi tới kênh sự kiện AI.",
    source: "platform-connector",
    tone: "good",
  },
  {
    id: "act-002",
    at: "13:08",
    title: "Nội dung cần kiểm duyệt",
    detail: "Claim y tế về sản phẩm đã chuyển sang hàng đợi duyệt trước khi AI trả lời.",
    source: "moderation",
    tone: "warn",
  },
  {
    id: "act-003",
    at: "13:07",
    title: "Cấu hình AI đang hoạt động",
    detail: "Nhân vật Graham LIVENTO phiên bản 3 đã được khóa cho phiên trực tiếp.",
    source: "ai-host",
    tone: "info",
  },
  {
    id: "act-004",
    at: "13:02",
    title: "Phiên trực tiếp đã phát",
    detail: "Phòng LiveKit và phiên phát đang ở trạng thái trực tiếp.",
    source: "stream-service",
    tone: "good",
  },
];
