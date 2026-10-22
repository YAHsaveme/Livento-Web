import { useEffect, useState } from "react";
import { safeThumbnailUrl } from "../avatarContracts";

// Never loads anything but a well-formed https URL; any load error falls back to a grey tile.
export function AvatarThumbnail({
  url,
  name,
  size = 48,
}: {
  url: string | null;
  name: string;
  size?: number;
}) {
  const safe = safeThumbnailUrl(url);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [safe]);
  const style = { width: size, height: size };
  if (!safe || failed)
    return (
      <span
        className="platform-admin__avatar-thumb platform-admin__avatar-thumb--empty"
        role="img"
        aria-label={`${name}: chưa có ảnh`}
        style={style}
      >
        Chưa có ảnh
      </span>
    );
  return (
    <img
      className="platform-admin__avatar-thumb"
      src={safe}
      alt={name}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
