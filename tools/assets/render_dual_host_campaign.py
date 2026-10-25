#!/usr/bin/env python3
"""Render the two-host Vinh Tien campaign master.

The transparent host clips are expected to be prepared by
``prepare_avatar_video.py``. This script keeps the original dialogue tracks,
extends silent body movement after each source clip, ducks the music beneath
speech, and switches both hosts between the main and project-video layouts.
"""

from __future__ import annotations

import argparse
import shutil
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DEFAULT_FFMPEG = shutil.which("ffmpeg")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ffmpeg", default=DEFAULT_FFMPEG, help="Path to ffmpeg")
    parser.add_argument(
        "--male-source",
        type=Path,
        default=Path(r"D:\EXE101\Avatar AI\Thanh Bình.mp4"),
    )
    parser.add_argument(
        "--female-source",
        type=Path,
        default=Path(r"D:\EXE101\Avatar AI\Trúc Ly.mp4"),
    )
    parser.add_argument(
        "--male-alpha",
        type=Path,
        default=ROOT
        / "apps/studio/assets/avatar/dual-hosts/thanh-binh-transparent.webm",
    )
    parser.add_argument(
        "--female-alpha",
        type=Path,
        default=ROOT / "apps/studio/assets/avatar/dual-hosts/truc-ly-transparent.webm",
    )
    parser.add_argument(
        "--background",
        type=Path,
        default=ROOT / "apps/studio/assets/vinhomes-green-paradise.png",
    )
    parser.add_argument(
        "--showcase",
        type=Path,
        default=ROOT / "apps/studio/assets/vinh-tien-project-showcase.mp4",
    )
    parser.add_argument(
        "--music",
        type=Path,
        default=ROOT
        / "apps/studio/assets/audio/vinh-tien/real-estate-cinematic-bed.ogg",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "apps/studio/assets/campaigns/vinh-tien-dual-host-master.mp4",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if not args.ffmpeg:
        raise SystemExit("Không tìm thấy ffmpeg. Hãy truyền --ffmpeg <đường-dẫn>.")

    inputs = [
        args.background,
        args.showcase,
        args.male_alpha,
        args.female_alpha,
        args.male_source,
        args.female_source,
        args.music,
    ]
    missing = [str(path) for path in inputs if not path.exists()]
    if missing:
        raise SystemExit("Thiếu tệp đầu vào:\n" + "\n".join(missing))

    args.output.parent.mkdir(parents=True, exist_ok=True)
    duration = "65.200"
    showcase_start = "11.700"
    showcase_end = "60.200"

    # Each speaking turn is cut together with silent movement from the same
    # source. This removes the false start in the male recording, prevents
    # speakers from overlapping, and keeps lip movement aligned with audio.
    filter_graph = f"""
[0:v]scale=1280:720,setsar=1,fps=25,trim=duration={duration},setpts=PTS-STARTPTS[background];
[1:v]crop=iw:ih-36:0:0,scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,setsar=1,fps=25,trim=duration=48.5,setpts=PTS-STARTPTS+{showcase_start}/TB[showcase];
[2:v]split=7[mi0][mturn1][mi1][mturn2][mi2][mturn3][mt1];
[mi0]trim=start=16:end=17.2,setpts=PTS-STARTPTS[m0];
[mturn1]trim=start=5.45:end=15.35,setpts=PTS-STARTPTS[m1];
[mi1]trim=start=15.35:end=33.1,setpts=PTS-STARTPTS[m2];
[mturn2]trim=start=33.1:end=42.35,setpts=PTS-STARTPTS[m3];
[mi2]trim=start=42.35:end=56.95,setpts=PTS-STARTPTS[m4];
[mturn3]trim=start=56.95:end=64.45,setpts=PTS-STARTPTS[m5];
[mt1]trim=start=16.2:end=21.2,setpts=PTS-STARTPTS[m6];
[m0][m1][m2][m3][m4][m5][m6]concat=n=7:v=1:a=0,trim=duration={duration},setpts=PTS-STARTPTS,split=2[maleLargeSource][maleSmallSource];
[3:v]split=8[fi0][fturn1][fi1][fturn2][ft1][ft2][ft3][ft4];
[fi0]trim=start=0:end=11.7,setpts=PTS-STARTPTS[f0];
[fturn1]trim=start=13.2:end=29.55,setpts=PTS-STARTPTS[f1];
[fi1]trim=start=29.55:end=40.5,setpts=PTS-STARTPTS[f2];
[fturn2]trim=start=42.5:end=55.7,setpts=PTS-STARTPTS[f3];
[ft1]trim=start=29.55:end=42.5,setpts=PTS-STARTPTS[f4];
[ft2]trim=start=29.55:end=42.5,setpts=PTS-STARTPTS[f5];
[ft3]trim=start=29.55:end=42.5,setpts=PTS-STARTPTS[f6];
[ft4]trim=start=29.55:end=42.5,setpts=PTS-STARTPTS[f7];
[f0][f1][f2][f3][f4][f5][f6][f7]concat=n=8:v=1:a=0,trim=duration={duration},setpts=PTS-STARTPTS,split=2[femaleLargeSource][femaleSmallSource];
[maleLargeSource]eq=brightness=0.070:contrast=1.01:saturation=0.96:gamma=1.07,scale=-2:740[maleLarge];
[femaleLargeSource]eq=brightness=-0.012:contrast=1.0:saturation=0.95:gamma=0.99,scale=-2:600[femaleLarge];
[maleSmallSource]eq=brightness=0.070:contrast=1.01:saturation=0.96:gamma=1.07,scale=-2:460[maleSmall];
[femaleSmallSource]eq=brightness=-0.012:contrast=1.0:saturation=0.95:gamma=0.99,scale=-2:380[femaleSmall];
[background][showcase]overlay=0:0:eof_action=pass:enable='between(t,{showcase_start},{showcase_end})'[stage0];
[stage0][maleLarge]overlay=115:-20:eof_action=pass:enable='not(between(t,{showcase_start},{showcase_end}))'[stage1];
[stage1][femaleLarge]overlay=770:120:eof_action=pass:enable='not(between(t,{showcase_start},{showcase_end}))'[stage2];
[stage2][maleSmall]overlay=20:260:eof_action=pass:enable='between(t,{showcase_start},{showcase_end})'[stage3];
[stage3][femaleSmall]overlay=1035:340:eof_action=pass:enable='between(t,{showcase_start},{showcase_end})',format=yuv420p[video];
[4:a]asplit=3[ma1][ma2][ma3];
[5:a]asplit=2[fa1][fa2];
[ma1]atrim=start=5.45:end=15.35,asetpts=PTS-STARTPTS,volume=1.35[maleTurn1];
[fa1]atrim=start=13.2:end=29.55,asetpts=PTS-STARTPTS,volume=1.35[femaleTurn1];
[ma2]atrim=start=33.1:end=42.35,asetpts=PTS-STARTPTS,volume=1.35[maleTurn2];
[fa2]atrim=start=42.5:end=55.7,asetpts=PTS-STARTPTS,volume=1.35[femaleTurn2];
[ma3]atrim=start=56.95:end=64.45,asetpts=PTS-STARTPTS,volume=1.35[maleTurn3];
anullsrc=r=48000:cl=stereo:d=1.2[introSilence];
anullsrc=r=48000:cl=stereo:d=0.6[gap1];
anullsrc=r=48000:cl=stereo:d=0.8[gap2];
anullsrc=r=48000:cl=stereo:d=0.9[gap3];
anullsrc=r=48000:cl=stereo:d=0.5[gap4];
anullsrc=r=48000:cl=stereo:d=5.0[tailSilence];
[introSilence][maleTurn1][gap1][femaleTurn1][gap2][maleTurn2][gap3][femaleTurn2][gap4][maleTurn3][tailSilence]concat=n=11:v=0:a=1,atrim=duration={duration},asetpts=PTS-STARTPTS[voices];
[6:a]atrim=duration={duration},asetpts=PTS-STARTPTS,volume='if(lt(t,1.2),0.55,if(lt(t,1.8),0.55-(t-1.2)*0.65,if(between(t,1.2,11.1)+between(t,11.7,28.05)+between(t,28.85,38.1)+between(t,39,52.2)+between(t,52.7,60.2),0.16,if(gte(t,60.2),0.42,0.30))))':eval=frame[music];
anullsrc=r=48000:cl=stereo:d={duration}[durationBase];
[durationBase][voices][music]amix=inputs=3:duration=first:normalize=0,alimiter=limit=0.94[audio]
""".replace("\n", "")

    command = [
        str(args.ffmpeg),
        "-y",
        "-loop",
        "1",
        "-framerate",
        "25",
        "-i",
        str(args.background),
        "-i",
        str(args.showcase),
        "-c:v",
        "libvpx-vp9",
        "-i",
        str(args.male_alpha),
        "-c:v",
        "libvpx-vp9",
        "-i",
        str(args.female_alpha),
        "-i",
        str(args.male_source),
        "-i",
        str(args.female_source),
        "-stream_loop",
        "-1",
        "-i",
        str(args.music),
        "-filter_complex",
        filter_graph,
        "-map",
        "[video]",
        "-map",
        "[audio]",
        "-t",
        duration,
        "-r",
        "25",
        "-c:v",
        "libx264",
        "-preset",
        "medium",
        "-crf",
        "18",
        "-profile:v",
        "high",
        "-level",
        "4.1",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-ar",
        "48000",
        "-movflags",
        "+faststart",
        str(args.output),
    ]
    print(f"Rendering {args.output}")
    subprocess.run(command, check=True)


if __name__ == "__main__":
    main()
