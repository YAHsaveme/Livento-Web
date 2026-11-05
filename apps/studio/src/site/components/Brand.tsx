import { liventoBrand, routePaths } from "@livento/web-contract";
import { publicSiteHref } from "../publicSite";

type BrandProps = {
  compact?: boolean;
  inverse?: boolean;
};

export function Brand({ compact = false, inverse = false }: BrandProps) {
  return (
    <a
      className={`site-brand${inverse ? " site-brand-inverse" : ""}`}
      href={publicSiteHref(routePaths.home)}
      aria-label={`Trang chủ ${liventoBrand.name}`}
    >
      <span className="site-brand-mark lv-logo-treatment" aria-hidden="true">
        <img src="/brand/official/livento-logoAsset-3.svg" alt="" width={33} height={42} />
      </span>
      <span className="site-brand-copy">
        <strong>{liventoBrand.name}</strong>
        {!compact && <small>{liventoBrand.descriptor}</small>}
      </span>
    </a>
  );
}
