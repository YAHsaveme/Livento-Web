import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  normalizeVietnameseVoiceTranscript,
  resolveStudioVoiceCommand,
} from "../src/components/studio/studioVoiceCommands.ts";

describe("studio voice commands", () => {
  it("normalizes Vietnamese accents and removes the wake word", () => {
    assert.equal(
      normalizeVietnameseVoiceTranscript("LIVENTO, mở Dự án gần nhất!"),
      "mo du an gan nhat",
    );
  });

  it("resolves navigation and reversible live controls", () => {
    assert.equal(
      resolveStudioVoiceCommand("Livento, mở dự án gần nhất").action,
      "open_latest_project",
    );
    assert.equal(resolveStudioVoiceCommand("sang bước nội dung").action, "go_to_content");
    assert.equal(resolveStudioVoiceCommand("tạm dừng livestream").action, "pause_stream");
    assert.equal(resolveStudioVoiceCommand("bắt đầu ghi hình").action, "start_recording");
    assert.equal(resolveStudioVoiceCommand("dừng ghi hình").action, "stop_recording");
  });

  it("understands both the old word (dự án) and the current word (phiên)", () => {
    for (const phrase of ["mở dự án gần nhất", "mở phiên gần nhất"])
      assert.equal(resolveStudioVoiceCommand(phrase).action, "open_latest_project", phrase);
    for (const phrase of ["tạo dự án mới", "dự án mới", "tạo phiên mới", "phiên mới"])
      assert.equal(resolveStudioVoiceCommand(phrase).action, "new_project", phrase);
    for (const phrase of ["mở dự án", "mở danh sách phiên", "xem phiên", "danh sách phiên"])
      assert.equal(resolveStudioVoiceCommand(phrase).action, "open_projects", phrase);
  });

  it("routes consequential broadcast commands to guarded actions", () => {
    assert.equal(resolveStudioVoiceCommand("bắt đầu livestream").action, "guarded_launch");
    assert.equal(resolveStudioVoiceCommand("kết thúc phiên livestream").action, "guarded_end");
  });

  it("does not guess when a sentence has no supported intent", () => {
    assert.equal(resolveStudioVoiceCommand("doanh thu hôm nay thế nào").action, "unknown");
  });
});
