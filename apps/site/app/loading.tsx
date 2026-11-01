import { CspImage } from "@/components/CspImage";

export default function Loading() {
  return (
    <main className="shell-state" role="status" aria-live="polite">
      <span className="shell-loader-mark lv-logo-treatment" aria-hidden="true">
        <CspImage
          src="/brand/official/livento-logoAsset-3.svg"
          width={42}
          height={54}
          alt=""
          loading="eager"
        />
      </span>
      <strong>Đang chuẩn bị LIVENTO</strong>
      <p>Giao diện sẽ sẵn sàng trong giây lát.</p>
    </main>
  );
}
