import { Check } from "lucide-react";
import { SCRIPT_FIRST_FLOW } from "../../constants/scriptFirst";
import type { StudioStepIndex } from "./StudioExperienceTypes";

// Script-first: connecting the avatar and going live are one last page, "Lên sóng".
const steps = SCRIPT_FIRST_FLOW
  ? (["Người dẫn AI", "Nội dung", "Kênh phát", "Lên sóng"] as const)
  : (["Người dẫn AI", "Nội dung", "Kênh phát", "Kiểm tra", "Lên sóng"] as const);
const CHANNEL_STEP = 2;

export function StudioJourneyRail({
  current,
  skipChannel = false,
  onNavigate,
}: {
  current: StudioStepIndex;
  // The channel is already chosen with the session: that step is not shown or counted.
  skipChannel?: boolean;
  onNavigate: (step: StudioStepIndex) => void;
}) {
  const shown = steps
    .map((label, index) => ({ label, step: index as StudioStepIndex }))
    .filter(({ step }) => !(skipChannel && step === CHANNEL_STEP));
  const position = shown.findIndex(({ step }) => step >= current);
  return (
    <nav className="studio-journey-rail" aria-label="Các bước chuẩn bị livestream">
      <div className="studio-journey-count">
        Bước {position + 1} / {shown.length}
      </div>
      <ol>
        {shown.map(({ label, step }, index) => {
          const complete = index < position;
          const active = index === position;
          return (
            <li
              key={label}
              className={`${complete ? "is-complete" : ""}${active ? " is-current" : ""}`}
            >
              <button
                type="button"
                aria-current={active ? "step" : undefined}
                aria-label={`${label}${complete ? ", đã hoàn thành" : active ? ", bước hiện tại" : ""}`}
                onClick={() => complete && onNavigate(step)}
                disabled={!complete}
              >
                <span>{complete ? <Check size={14} /> : index + 1}</span>
                <strong>{label}</strong>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
