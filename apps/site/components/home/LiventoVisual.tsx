import { findLiventoVisualAsset } from "@livento/web-contract/visual-media";
import { CspImage } from "@/components/CspImage";

type LiventoVisualProps = {
  assetId: string;
  className?: string;
  sizes: string;
  showDisclosure?: boolean;
};

export function LiventoVisual({
  assetId,
  className = "",
  sizes,
  showDisclosure = false,
}: LiventoVisualProps) {
  const asset = findLiventoVisualAsset(assetId);
  if (!asset) throw new Error(`Không tìm thấy visual LIVENTO: ${assetId}`);

  return (
    <figure
      className={`livento-visual ${className}`.trim()}
      data-asset-id={asset.id}
      data-evidence={asset.evidence}
    >
      <span className="livento-visual__fallback" aria-hidden="true">
        {asset.fallback.label}
      </span>
      <CspImage
        className="livento-visual__image"
        src={asset.src}
        alt={asset.alt}
        width={asset.width}
        height={asset.height}
        sizes={sizes}
        loading={asset.loading}
        fetchPriority={asset.fetchPriority}
      />
      {showDisclosure ? <figcaption>{asset.disclosure}</figcaption> : null}
    </figure>
  );
}
