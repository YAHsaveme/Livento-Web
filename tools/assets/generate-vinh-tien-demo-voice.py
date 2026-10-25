#!/usr/bin/env python3
"""Generate the Vịnh Tiên demo narration entirely on the local machine.

The script reads the campaign copy from the TypeScript source of truth and
uses the Apache-2.0 Kokoro Vietnamese model. No narration or credential leaves
the machine. Production speech continues to use Livento's backend-only
LiveAvatar/TTS pipeline.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import sys


CAMPAIGN_PATTERN = re.compile(
    r'id:\s*"(?P<id>[a-z-]+)"[\s\S]*?narration:\s*\n\s*'
    r'(?P<text>"(?:[^"\\]|\\.)*")',
)


def parse_campaign(path: Path) -> list[tuple[str, str]]:
    source = path.read_text(encoding="utf-8")
    try:
        source = source.split("cues: [", maxsplit=1)[1]
    except IndexError as exc:
        raise RuntimeError("Campaign source does not contain a cues array") from exc
    cues = [
        (match.group("id"), json.loads(match.group("text")))
        for match in CAMPAIGN_PATTERN.finditer(source)
    ]
    if len(cues) != 5:
        raise RuntimeError(f"Expected 5 campaign cues, found {len(cues)}")
    return cues


def configure_local_runtime(runtime: Path, source: Path) -> None:
    for path in (runtime, source):
        if not path.exists():
            raise RuntimeError(f"Required local Kokoro path is missing: {path}")
        sys.path.insert(0, str(path.resolve()))


def generate(
    campaign: Path,
    output: Path,
    voice: str,
    speed: float,
    runtime: Path,
    source: Path,
) -> None:
    configure_local_runtime(runtime, source)

    import soundfile as sf
    from kokoro_vietnamese.onnx_cli import KokoroVietnameseONNX

    output.mkdir(parents=True, exist_ok=True)
    tts = KokoroVietnameseONNX(device="cpu", voice=voice)
    voice_slug = voice.replace("_", "-")
    for cue_id, narration in parse_campaign(campaign):
        target = output / f"vinh-tien-{cue_id}-{voice_slug}.wav"
        audio, _phonemes = tts.synthesize(narration, speed=speed)
        if len(audio) == 0:
            raise RuntimeError(f"Kokoro returned no audio for cue {cue_id}")
        sf.write(target, audio, 24000, subtype="PCM_16")
        print(f"Generated {target} ({len(audio) / 24000:.1f}s)")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate the Vịnh Tiên Vietnamese male demo voice"
    )
    parser.add_argument(
        "--campaign",
        type=Path,
        default=Path("apps/studio/src/studio/greenParadiseCampaign.ts"),
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("apps/studio/assets/audio/vinh-tien"),
    )
    parser.add_argument("--voice", default="hung_thinh")
    parser.add_argument("--speed", type=float, default=1.12)
    parser.add_argument(
        "--runtime",
        type=Path,
        default=Path("tmp/kokoro-vietnamese-runtime"),
    )
    parser.add_argument(
        "--source",
        type=Path,
        default=Path("tmp/Kokoro-Vietnamese/src"),
    )
    args = parser.parse_args()
    generate(
        args.campaign,
        args.output,
        args.voice,
        args.speed,
        args.runtime,
        args.source,
    )


if __name__ == "__main__":
    main()
