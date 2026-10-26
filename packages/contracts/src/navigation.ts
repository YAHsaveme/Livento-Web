import { routePaths } from "./routes.ts";

export const primaryNavigation = [
  { label: "Sản phẩm", href: routePaths.product },
  { label: "Người dẫn AI", href: routePaths.kolMarketplace },
  { label: "Quy trình", href: `${routePaths.home}#quy-trinh` },
  { label: "Bảng giá", href: `${routePaths.home}#bang-gia` },
  { label: "Tải LIVENTO", href: routePaths.download },
  { label: "Tài nguyên", href: `${routePaths.home}#tai-nguyen` },
] as const;

export const footerNavigation = [
  {
    title: "Sản phẩm",
    links: [
      { label: "Nền tảng LIVENTO", href: routePaths.product },
      { label: "Kho Người dẫn AI", href: routePaths.kolMarketplace },
      { label: "Bảng điều phối", href: routePaths.studio },
      { label: "Bảng giá", href: `${routePaths.home}#bang-gia` },
      { label: "Tải LIVENTO", href: routePaths.download },
    ],
  },
  {
    title: "Công ty",
    links: [
      { label: "Về LIVENTO", href: routePaths.about },
      { label: "Liên hệ", href: routePaths.contact },
      { label: "Trung tâm trợ giúp", href: routePaths.help },
      { label: "Đăng nhập", href: routePaths.login },
      { label: "Tạo tài khoản", href: routePaths.register },
    ],
  },
  {
    title: "Pháp lý",
    links: [
      { label: "Bảo mật", href: routePaths.privacy },
      { label: "Điều khoản", href: routePaths.terms },
      { label: "Trạng thái hệ thống", href: routePaths.studio },
    ],
  },
] as const;
