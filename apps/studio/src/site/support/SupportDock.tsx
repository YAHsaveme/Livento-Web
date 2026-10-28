import { SupportChat } from "./SupportChat";

export function SupportDock() {
  return (
    <div
      className="support-dock support-dock-compact livento-assistant"
      aria-label="Trợ lý AI LIVENTO"
    >
      <SupportChat />
    </div>
  );
}
