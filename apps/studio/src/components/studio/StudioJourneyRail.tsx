import { Check } from "lucide-react";
import { SCRIPT_FIRST_FLOW } from "../../constants/scriptFirst";
import type { StudioStepIndex } from "./StudioExperienceTypes";

// Script-first: the avatar is connected in step 4, so that step is named after what it does.
const steps = [
  "Người dẫn AI",
  "Nội dung",
  "Kênh phát",
  SCRIPT_FIRST_FLOW ? "Kết nối avatar" : "Kiểm tra",
  "Lên sóng",
] as const;

export function StudioJourneyRail({
  current,
  onNavigate,
}: {
  current: StudioStepIndex;
  onNavigate: (step: StudioStepIndex) => void;
}) {
  return (
    <nav className="studio-journey-rail" aria-label="Các bước chuẩn bị livestream">
      <div className="studio-journey-count">
        Bước {current + 1} / {steps.length}
      </div>
      <ol>
        {steps.map((label, index) => {
          const step = index as StudioStepIndex;
          const complete = index < current;
          const active = index === current;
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
