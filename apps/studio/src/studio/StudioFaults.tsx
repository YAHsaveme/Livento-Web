// M7 7.2: fault isolation for Studio. A render error is confined to the nearest boundary and the
// customer only sees a short Vietnamese card; the technical detail is never shown.
import { Component, type ReactNode } from "react";
import { faultLogLine } from "./faultLog";
import "./studioFaults.scss";

export function FaultCard({
  title,
  body,
  onRetry,
  busy,
}: {
  title: string;
  body: string;
  onRetry?: () => void;
  busy?: boolean;
}) {
  return (
    <section className="studio-fault-card" role="alert">
      <strong>{title}</strong>
      <p>{body}</p>
      {onRetry ? (
        <button type="button" className="studio-secondary-button" onClick={onRetry} disabled={busy}>
          Thử lại
        </button>
      ) : null}
    </section>
  );
}

export function OptionalDataCard({
  label,
  onRetry,
  busy,
}: {
  label: string;
  onRetry: () => void;
  busy?: boolean;
}) {
  return (
    <FaultCard
      title={`Chưa tải được ${label}`}
      body="Phần này có thể đang bận hoặc tạm thời chưa đọc được. Phần phát live vẫn dùng bình thường."
      onRetry={onRetry}
      busy={busy}
    />
  );
}

export function OptionalLoadingCard({ label }: { label: string }) {
  return (
    <section className="studio-fault-card" role="status">
      <strong>Đang tải {label}</strong>
    </section>
  );
}

export function RealtimeLossBanner({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="studio-realtime-notice" role="status">
      {message}
    </div>
  );
}

interface BoundaryProps {
  label: string;
  fullPage?: boolean;
  children: ReactNode;
}

export class ErrorBoundary extends Component<BoundaryProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    // Controlled log: area and error class only. No message, stack, URL or token.
    console.error(faultLogLine(this.props.label, error));
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const card = (
      <FaultCard
        title="Có lỗi, thử lại"
        body={`Phần "${this.props.label}" tạm thời không hiển thị được. Các phần khác của Studio vẫn dùng bình thường.`}
        onRetry={() => this.setState({ failed: false })}
      />
    );
    return this.props.fullPage ? <main className="studio-gate">{card}</main> : card;
  }
}
