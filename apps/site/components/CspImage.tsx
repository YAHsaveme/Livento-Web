import { getImageProps, type ImageProps } from "next/image";

/**
 * Keeps Next.js responsive image optimization without emitting an inline style
 * attribute, so images remain compatible with the application's strict CSP.
 * Positioning for fill images is owned by the surrounding component stylesheet.
 */
export function CspImage(props: ImageProps) {
  // The sources are already compressed WebP; quality 90 keeps the optimizer's re-encode from softening them further.
  const { props: optimizedProps } = getImageProps({ quality: 90, ...props });
  const { alt, ...imageProps } = optimizedProps;

  // eslint-disable-next-line @next/next/no-img-element -- getImageProps keeps optimization while CSS replaces the forbidden inline style.
  return <img alt={alt} {...imageProps} style={undefined} />;
}
