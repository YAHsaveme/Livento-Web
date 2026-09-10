import liventoLogo from "../../../assets/livento-logo.png";

type LiventoLoaderProps = {
  label?: string;
  compact?: boolean;
};

export function LiventoLoader({
  label = "LIVENTO đang chuẩn bị không gian làm việc",
  compact = false,
}: LiventoLoaderProps) {
  return (
    <div
      className={`livento-loader${compact ? " livento-loader-compact" : ""}`}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="livento-loader-orbit" aria-hidden="true">
        <span className="livento-loader-ring livento-loader-ring-outer" />
        <span className="livento-loader-ring livento-loader-ring-inner" />
        <span className="livento-loader-logo">
          <img src={liventoLogo} alt="" />
        </span>
      </div>
      <p>{label}</p>
    </div>
  );
}
