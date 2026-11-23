import { Cable, Check, ChevronDown, ChevronUp, Radio, Sparkles, WandSparkles } from "lucide-react";
import type { StreamSession } from "../../types";

type GuideStep = {
  title: string;
  text: string;
  done: boolean;
  actionLabel: string;
  disabled: boolean;
  onAction: () => void;
  Icon: typeof Sparkles;
};

type StudioSetupGuideProps = {
  stream: StreamSession;
  runtimeReady: boolean;
  runtimeActive: boolean;
  catalogReady: boolean;
  channelReady: boolean;
  canOperate: boolean;
  busyAction: string | null;
  expanded: boolean;
  onExpandedChange: (value: boolean) => void;
  onStartRuntime: () => void;
  onPrepareCatalog: () => void;
  onOpenPlatforms: () => void;
  onAdvanceStream: () => void;
};

function streamActionLabel(status: StreamSession["status"]) {
  if (status === "draft" || status === "scheduled") return "Bắt đầu chuẩn bị";
  if (status === "preparing") return "Xác nhận sẵn sàng";
  if (status === "ready") return "Phát trực tiếp";
  if (status === "live") return "Phiên đang phát";
  if (status === "paused") return "Tiếp tục phiên live";
  return "Xem trạng thái phiên";
}

export function StudioSetupGuide(props: StudioSetupGuideProps) {
  const steps: GuideStep[] = [
    {
      title: "Chuẩn bị người dẫn AI",
      text: "Kiểm tra hình ảnh, giọng nói và khởi động người dẫn.",
      done: props.runtimeActive,
      actionLabel: props.runtimeActive ? "Đã sẵn sàng" : "Khởi động người dẫn AI",
      disabled:
        !props.canOperate ||
        !props.runtimeReady ||
        props.runtimeActive ||
        Boolean(props.busyAction),
      onAction: props.onStartRuntime,
      Icon: Sparkles,
    },
    {
      title: "Chuẩn bị nội dung",
      text: "Nạp sản phẩm đang bán và tạo kịch bản bán hàng.",
      done: props.catalogReady,
      actionLabel: props.catalogReady ? "Đã có kịch bản" : "Chuẩn bị nội dung",
      disabled:
        !props.canOperate ||
        !props.runtimeActive ||
        props.catalogReady ||
        Boolean(props.busyAction),
      onAction: props.onPrepareCatalog,
      Icon: WandSparkles,
    },
    {
      title: "Kết nối kênh bán",
      text: "Chọn TikTok, Facebook, YouTube hoặc điểm phát đã được cấp quyền.",
      done: props.channelReady,
      actionLabel: props.channelReady ? "Kênh đã kết nối" : "Kết nối kênh",
      disabled: !props.canOperate || props.channelReady || Boolean(props.busyAction),
      onAction: props.onOpenPlatforms,
      Icon: Cable,
    },
    {
      title: "Kiểm tra và phát",
      text: "Xác nhận lần cuối trước khi đưa người dẫn AI lên sóng.",
      done: props.stream.status === "live",
      actionLabel: streamActionLabel(props.stream.status),
      disabled:
        !props.canOperate ||
        !props.runtimeActive ||
        !props.catalogReady ||
        !props.channelReady ||
        props.stream.status === "live" ||
        Boolean(props.busyAction),
      onAction: props.onAdvanceStream,
      Icon: Radio,
    },
  ];
  const currentStep = Math.max(
    0,
    steps.findIndex((step) => !step.done),
  );

  return (
    <section
      className={`studio-guide${props.expanded ? " is-expanded" : ""}`}
      aria-labelledby="studio-guide-title"
    >
      <header className="studio-guide-header">
        <div>
          <span>Hướng dẫn thiết lập</span>
          <h2 id="studio-guide-title">
            {steps.every((step) => step.done)
              ? "Phiên livestream đang hoạt động"
              : `Bước tiếp theo: ${steps[currentStep].title}`}
          </h2>
          <p>Mỗi bước chỉ hiển thị những việc cần làm để phiên live sẵn sàng.</p>
        </div>
        <button
          type="button"
          className="studio-guide-toggle"
          aria-expanded={props.expanded}
          onClick={() => props.onExpandedChange(!props.expanded)}
        >
          {props.expanded ? "Thu gọn" : "Mở hướng dẫn"}
          {props.expanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
        </button>
      </header>

      {props.expanded && (
        <ol className="studio-guide-steps">
          {steps.map((step, index) => {
            const active = index === currentStep && !step.done;
            const Icon = step.Icon;
            return (
              <li
                className={`${step.done ? "is-done" : ""}${active ? " is-current" : ""}`}
                key={step.title}
              >
                <span className="studio-guide-step-number" aria-hidden="true">
                  {step.done ? <Check size={16} /> : index + 1}
                </span>
                <Icon className="studio-guide-step-icon" size={20} />
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </div>
                <button type="button" onClick={step.onAction} disabled={step.disabled || step.done}>
                  {step.actionLabel}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
