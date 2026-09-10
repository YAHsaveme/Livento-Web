import { liventoBrand, routePaths } from "@livento/web-contract";
import Link from "next/link";
import liventoLogo from "../../studio/assets/livento-logo.png";
import { CspImage } from "./CspImage";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link className="brand" href={routePaths.home} aria-label={`Trang chủ ${liventoBrand.name}`}>
      <CspImage src={liventoLogo} width={42} height={42} alt="" loading="eager" />
      <span>
        <strong>{liventoBrand.name}</strong>
        {!compact && <small>{liventoBrand.descriptor}</small>}
      </span>
    </Link>
  );
}
