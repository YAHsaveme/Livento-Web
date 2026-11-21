export type StudioVoiceAction =
  | "new_project"
  | "open_latest_project"
  | "open_projects"
  | "refresh"
  | "go_to_kol"
  | "go_to_content"
  | "go_to_channels"
  | "go_to_review"
  | "go_to_launch"
  | "open_preview"
  | "open_platforms"
  | "open_moderation"
  | "interrupt_kol"
  | "pause_stream"
  | "resume_stream"
  | "start_recording"
  | "stop_recording"
  | "guarded_launch"
  | "guarded_end"
  | "help"
  | "unknown";

export type StudioVoiceCommand = {
  action: StudioVoiceAction;
  normalizedTranscript: string;
};

type CommandPattern = {
  action: Exclude<StudioVoiceAction, "unknown">;
  patterns: RegExp[];
};

const commandPatterns: CommandPattern[] = [
  {
    action: "pause_stream",
    patterns: [/\b(tam dung|tam ngung) (phien |livestream|live)?\b/],
  },
  {
    action: "guarded_end",
    patterns: [/\b(ket thuc|dung|tat|ngung) (phien )?(live|livestream|phat truc tiep)\b/],
  },
  {
    action: "guarded_launch",
    patterns: [/\b(phat truc tiep|bat dau livestream|bat dau live|len song)\b/],
  },
  {
    action: "stop_recording",
    patterns: [/\b(dung|ngung|ket thuc) (ghi hinh|ghi video|thu hinh)\b/],
  },
  {
    action: "start_recording",
    patterns: [/\b(bat dau )?(ghi hinh|ghi video|thu hinh)\b/],
  },
  {
    action: "open_latest_project",
    patterns: [/\b(mo|tiep tuc) (lai )?(du an|phien) (gan nhat|moi nhat|truoc)\b/],
  },
  {
    action: "new_project",
    patterns: [/\b(tao|bat dau|mo) (mot )?(du an|phien) moi\b/, /\b(du an|phien) moi\b/],
  },
  {
    action: "open_projects",
    patterns: [
      /\b(mo|xem|ve) (thu vien |danh sach )?(du an|phien)\b/,
      /\bdanh sach (du an|phien)\b/,
    ],
  },
  {
    action: "go_to_kol",
    patterns: [/\b(buoc|chon|doi|thay doi) (kol|nguoi dan|mc)\b/, /\bbuoc mot\b/],
  },
  {
    action: "go_to_content",
    patterns: [/\b(buoc|mo|sang) (noi dung|kich ban|media)\b/, /\bbuoc hai\b/],
  },
  {
    action: "go_to_channels",
    patterns: [/\b(buoc|mo|sang) (kenh|kenh phat|nen tang)\b/, /\bbuoc ba\b/],
  },
  {
    action: "go_to_review",
    patterns: [/\b(buoc|mo|sang) (kiem tra|xem lai|duyet|ket noi avatar)\b/, /\bbuoc bon\b/],
  },
  {
    action: "go_to_launch",
    patterns: [/\b(buoc|mo|sang) (san sang|chuan bi phat)\b/, /\bbuoc nam\b/],
  },
  {
    action: "resume_stream",
    patterns: [/\b(tiep tuc|phat tiep) (phien |livestream|live)?\b/],
  },
  {
    action: "interrupt_kol",
    patterns: [/\b(ngat loi|dung noi|im lang) (kol|mc|nguoi dan)?\b/],
  },
  {
    action: "open_moderation",
    patterns: [/\b(mo|xem|kiem tra) (binh luan|kiem duyet|noi dung can duyet)\b/],
  },
  {
    action: "open_platforms",
    patterns: [/\b(mo|xem|quan ly|kiem tra) (kenh phat|nen tang|tiktok|youtube|facebook)\b/],
  },
  {
    action: "open_preview",
    patterns: [/\b(mo|xem) (ban )?(xem truoc|tin hieu rieng|preview)\b/],
  },
  {
    action: "refresh",
    patterns: [/\b(dong bo|tai lai|cap nhat du lieu|lam moi)\b/],
  },
  {
    action: "help",
    patterns: [/\b(tro giup|huong dan|lenh nao|co the lam gi)\b/],
  },
];

export function normalizeVietnameseVoiceTranscript(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\blivento\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveStudioVoiceCommand(transcript: string): StudioVoiceCommand {
  const normalizedTranscript = normalizeVietnameseVoiceTranscript(transcript);
  const match = commandPatterns.find((command) =>
    command.patterns.some((pattern) => pattern.test(normalizedTranscript)),
  );
  return {
    action: match?.action || "unknown",
    normalizedTranscript,
  };
}
