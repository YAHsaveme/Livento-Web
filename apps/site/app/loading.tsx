export default function Loading() {
  return (
    <main className="shell-state" aria-live="polite" aria-busy="true">
      <span className="shell-loader-mark" aria-hidden="true">
        L
      </span>
      <strong>Đang chuẩn bị LIVENTO</strong>
      <p>Giao diện sẽ sẵn sàng trong giây lát.</p>
    </main>
  );
}
