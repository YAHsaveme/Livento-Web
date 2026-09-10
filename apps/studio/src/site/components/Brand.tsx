import { liventoBrand, routePaths } from "@livento/web-contract";
import liventoLogo from "../../../assets/livento-logo.png";

type BrandProps = {
  compact?: boolean;
  inverse?: boolean;
};

export function Brand({ compact = false, inverse = false }: BrandProps) {
  return (
    <a
      className={`site-brand${inverse ? " site-brand-inverse" : ""}`}
      href={routePaths.home}
      aria-label={`Trang chủ ${liventoBrand.name}`}
    >
      <span className="site-brand-mark" aria-hidden="true">
        <img src={liventoLogo} alt="" />
      </span>
      <span className="site-brand-copy">
        <strong>{liventoBrand.name}</strong>
        {!compact && <small>{liventoBrand.descriptor}</small>}
      </span>
    </a>
  );
}
