import {
  Package,
  ImagePlay,
  Activity,
  Archive,
  Bot,
  Boxes,
  CircleDollarSign,
  ChartNoAxesCombined,
  LayoutDashboard,
  MonitorPlay,
  Radio,
  Router,
  ShieldCheck,
  Users,
  Wifi,
} from "lucide-react";
import type { BackendModuleKey } from "./types";

export const moduleIcons: Record<BackendModuleKey, typeof LayoutDashboard> = {
  command: LayoutDashboard,
  "live-studio": MonitorPlay,
  workspace: Users,
  "ai-host": Bot,
  products: Package,
  "media-orders": ImagePlay,
  stream: Radio,
  platform: Router,
  moderation: ShieldCheck,
  assets: Boxes,
  realtime: Wifi,
  usage: CircleDollarSign,
  analytics: ChartNoAxesCombined,
  audit: Archive,
};

export const activityToneIcons = {
  good: ShieldCheck,
  warn: Activity,
  danger: Activity,
  info: Activity,
};
