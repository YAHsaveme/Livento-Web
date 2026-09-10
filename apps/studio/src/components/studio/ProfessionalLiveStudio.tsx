import "./guided-studio.scss";
import { GuidedLiveStudio } from "./GuidedLiveStudio";
import type { StudioExperienceProps } from "./StudioExperienceTypes";

export function ProfessionalLiveStudio(props: StudioExperienceProps) {
  return <GuidedLiveStudio {...props} />;
}
