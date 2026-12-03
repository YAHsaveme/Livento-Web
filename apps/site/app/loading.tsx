import { liventoBrand } from "@livento/web-contract";
import { CspImage } from "@/components/CspImage";
import styles from "./loading.module.scss";

export default function Loading() {
  return (
    <main className={styles.screen}>
      <div className={styles.content} role="status">
        <span className="shell-loader-mark lv-logo-treatment" aria-hidden="true">
          <CspImage
            src="/brand/official/livento-logoAsset-3.svg"
            width={42}
            height={54}
            alt=""
            loading="eager"
            unoptimized
          />
        </span>
        <span className={styles.wordmark}>{liventoBrand.name}</span>
        <span className={styles.indicator} aria-hidden="true" />
        <p className={styles.message}>Đang tải trang</p>
      </div>
    </main>
  );
}
