import type { AvatarCatalogItem } from "./types";

// Demo-mode stand-in for GET /ai-runtime/avatar-catalog (no provider references, like the real API).
export const mockAvatarCatalog: AvatarCatalogItem[] = [
  {
    id: "00000000-0000-4000-8000-0000000000a1",
    slug: "nhat-anh",
    display_name: "Nhật Anh",
    gender: "male",
    language: "vi",
    sample_line: "Chào cả nhà, mình là Nhật Anh. Hôm nay mình sẽ cùng bạn khám phá sản phẩm nhé.",
    tier: "standard",
    suggested_voice_id: "Hải Đăng",
    eligible: true,
  },
  {
    id: "00000000-0000-4000-8000-0000000000a2",
    slug: "nu-mac-dinh",
    display_name: "Nữ mặc định",
    gender: "female",
    language: "vi",
    sample_line: "Chào cả nhà, mình là Trúc Ly. Mình rất vui được giới thiệu sản phẩm cho bạn.",
    tier: "standard",
    suggested_voice_id: "Trúc Ly",
    eligible: true,
  },
];
