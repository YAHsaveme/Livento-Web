import { liventoBrand, routePaths } from "@livento/web-contract";
import Link from "next/link";

import { CspImage } from "./CspImage";

export function Brand({
  compact = false,
  inverse = false,
}: {
  compact?: boolean;
  inverse?: boolean;
}) {
  return (
    <Link
      className={inverse ? "brand brand-inverse" : "brand"}
      href={routePaths.home}
      aria-label={`Trang chủ ${liventoBrand.name}`}
    >
      <span className="brand-mark-plate lv-logo-treatment" aria-hidden="true">
        <CspImage
          src="/brand/official/livento-logoAsset-3.svg"
          width={33}
          height={42}
          alt=""
          loading="eager"
        />
      </span>
      <span>
        <strong>{liventoBrand.name}</strong>
        {!compact && <small>{liventoBrand.descriptor}</small>}
      </span>
    </Link>
  );
}
