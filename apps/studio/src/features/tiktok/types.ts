export interface TikTokReadiness {
  platform: "tiktok";
  can_connect_account: boolean;
  can_read_public_videos?: boolean;
  can_publish_direct_post: boolean;
  can_publish_live_rtmp: boolean;
  oauth: {
    configured: boolean;
    redirect_uri_configured: boolean;
    state_protection: boolean;
    scopes?: string[];
    missing_config?: string[];
  };
  live: {
    public_create_live_api_available: boolean;
    manual_rtmp_required: boolean;
    rtmp_publishing_enabled: boolean;
    embed_domain?: string;
    embed_domain_approved: boolean;
    supported_modes: string[];
    notes?: string[];
  };
  content_posting: {
    enabled_by_scope: boolean;
    required_scopes: string[];
    granted_scopes?: string[];
  };
  webhook_activity?: TikTokWebhookActivity;
  required_actions?: string[];
}

export interface TikTokCreatorInfo {
  creator_avatar_url: string;
  creator_username: string;
  creator_nickname: string;
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number;
}

export interface TikTokProfile {
  connection_id: string;
  open_id: string;
  union_id?: string;
  display_name: string;
  avatar_url?: string;
}

export interface TikTokVideoPost {
  request_id?: string;
  post_info: {
    title: string;
    privacy_level: string;
    disable_comment: boolean;
    disable_duet: boolean;
    disable_stitch: boolean;
    brand_content_toggle: boolean;
    brand_organic_toggle: boolean;
    is_aigc: boolean;
  };
  source_info: { source: "PULL_FROM_URL"; video_url: string };
}

export interface TikTokPostStatus {
  status: string;
  fail_reason?: string;
  publicaly_available_post_id?: string[];
  uploaded_bytes?: number;
  downloaded_bytes?: number;
}

export interface TikTokVideoDraft {
  title: string;
  privacy: string;
  allowComment: boolean;
  allowDuet: boolean;
  allowStitch: boolean;
  commercial: boolean;
  ownBrand: boolean;
  paidPartnership: boolean;
  aiGenerated: boolean;
  consent: boolean;
}

export interface TikTokWebhookActivity {
  received_count: number;
  pending_count: number;
  processing_count: number;
  failed_count: number;
  last_received_at?: string;
  last_processed_at?: string;
}

export interface TikTokPublication extends TikTokPostStatus {
  last_status_checked_at?: string;
  automatic_check_expired?: boolean;
  id: string;
  request_id: string;
  connection_id: string;
  caption: string;
  privacy_level: string;
  source: string;
  publish_id?: string;
  created_at: string;
  updated_at: string;
}
export interface TikTokPublicationPage {
  items: TikTokPublication[];
  next_cursor?: string;
}

export interface TikTokVideo {
  id: string;
  create_time: number;
  title: string;
  video_description: string;
  cover_image_url?: string;
  share_url?: string;
  duration: number;
  height: number;
  width: number;
  view_count?: string;
  like_count?: string;
  comment_count?: string;
  share_count?: string;
  is_aigc?: boolean;
}
export interface TikTokVideoPage {
  videos: TikTokVideo[];
  cursor?: string;
  has_more: boolean;
}
