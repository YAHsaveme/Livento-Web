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
        <span className="livento-loader-ribbon livento-loader-ribbon-back" />
        <span className="livento-loader-ring livento-loader-ring-outer" />
        <span className="livento-loader-ring livento-loader-ring-inner" />
        <span className="livento-loader-ribbon livento-loader-ribbon-front" />
        <span className="livento-loader-logo lv-logo-treatment">
          <img src="/brand/official/livento-logoAsset-3.svg" alt="" width={56} height={71} />
        </span>
      </div>
      <p>{label}</p>
    </div>
  );
}
