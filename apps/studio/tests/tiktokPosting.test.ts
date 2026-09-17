import assert from "node:assert/strict";
import { test } from "node:test";
import {
  initialVideoDraft,
  videoPostProblem,
  videoPostRequest,
} from "../src/features/tiktok/posting-rules";
import type { TikTokCreatorInfo } from "../src/features/tiktok/types";
import type { Artifact } from "../src/types";

const creator: TikTokCreatorInfo = {
  creator_nickname: "Test account",
  creator_username: "fixture",
  creator_avatar_url: "",
  privacy_level_options: ["SELF_ONLY", "PUBLIC_TO_EVERYONE"],
  comment_disabled: false,
  duet_disabled: true,
  stitch_disabled: false,
  max_video_post_duration_sec: 60,
};
const video: Artifact = {
  id: "media-1",
  tenant_id: "tenant-a",
  type: "video",
  status: "ready",
  url: "https://media.example/video.mp4",
};
const valid = { ...initialVideoDraft, privacy: "PUBLIC_TO_EVERYONE", consent: true };

test("posting requires explicit choices and a preview with a verified duration", () => {
  assert.equal(initialVideoDraft.privacy, "");
  assert.equal(
    initialVideoDraft.allowComment ||
      initialVideoDraft.allowDuet ||
      initialVideoDraft.allowStitch ||
      initialVideoDraft.commercial ||
      initialVideoDraft.consent,
    false,
  );
  for (const duration of [null, Number.NaN, Infinity, 0, 61])
    assert.ok(videoPostProblem(valid, creator, video, "tenant-a", duration));
  assert.ok(videoPostProblem({ ...valid, privacy: "" }, creator, video, "tenant-a", 30));
  assert.ok(videoPostProblem({ ...valid, consent: false }, creator, video, "tenant-a", 30));
  assert.equal(videoPostProblem(valid, creator, video, "tenant-a", 60), "");
});

test("posting rejects other-tenant media and changed creator permissions", () => {
  assert.ok(videoPostProblem(valid, creator, video, "tenant-b", 30));
  assert.ok(videoPostProblem(valid, creator, { ...video, status: "pending" }, "tenant-a", 30));
  assert.ok(
    videoPostProblem(
      valid,
      creator,
      { ...video, url: "http://media.example/video.mp4" },
      "tenant-a",
      30,
    ),
  );
  assert.ok(videoPostProblem({ ...valid, allowDuet: true }, creator, video, "tenant-a", 30));
  assert.ok(
    videoPostProblem(
      valid,
      { ...creator, privacy_level_options: ["SELF_ONLY"] },
      video,
      "tenant-a",
      30,
    ),
  );
});

test("commercial disclosure must select a brand and cannot pair paid content with private visibility", () => {
  assert.ok(videoPostProblem({ ...valid, commercial: true }, creator, video, "tenant-a", 30));
  assert.ok(
    videoPostProblem(
      { ...valid, commercial: true, paidPartnership: true, privacy: "SELF_ONLY" },
      creator,
      video,
      "tenant-a",
      30,
    ),
  );
  assert.equal(
    videoPostProblem(
      { ...valid, commercial: true, ownBrand: true },
      creator,
      video,
      "tenant-a",
      30,
    ),
    "",
  );
  assert.deepEqual(
    videoPostRequest(
      { ...valid, ownBrand: true, paidPartnership: true, commercial: false },
      video.url,
    ).post_info,
    {
      title: "",
      privacy_level: "PUBLIC_TO_EVERYONE",
      disable_comment: true,
      disable_duet: true,
      disable_stitch: true,
      brand_content_toggle: false,
      brand_organic_toggle: false,
      is_aigc: false,
    },
  );
});
