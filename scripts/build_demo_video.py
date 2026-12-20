"""Lay the spoken walkthrough under the demo stills. Not part of the app runtime."""

import subprocess
from pathlib import Path

import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
ROOT = Path(__file__).resolve().parents[1] / "docs" / "demo"
FRAMES = ROOT / "frames"
AUDIO = ROOT / "myhealth-demo-narration.wav"
OUTPUT = ROOT / "myhealth-demo.mp4"

ORDER = [
    "04-clinician-signin.png",
    "05-clinician-visit.png",
    "01-companion-today.png",
    "02-companion-letter.png",
    "03-pharmacy-warning.png",
]


def main() -> None:
    wav = AUDIO.read_bytes()
    seconds = max(1.0, (len(wav) - 44) / 48000)
    each = seconds / len(ORDER)
    inputs: list[str] = ["-i", str(AUDIO)]
    filters: list[str] = []
    for index, name in enumerate(ORDER):
        inputs.extend(["-loop", "1", "-t", f"{each:.3f}", "-i", str(FRAMES / name)])
        filters.append(
            f"[{index + 1}:v]scale=1280:720:force_original_aspect_ratio=decrease,"
            f"pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0xF4F7F5,setsar=1,fps=30[v{index}]"
        )
    concat = "".join(f"[v{index}]" for index in range(len(ORDER)))
    filters.append(f"{concat}concat=n={len(ORDER)}:v=1:a=0[v]")
    subprocess.check_call(
        [
            FFMPEG,
            "-y",
            *inputs,
            "-filter_complex",
            ";".join(filters),
            "-map",
            "[v]",
            "-map",
            "0:a",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-shortest",
            str(OUTPUT),
        ]
    )
    print(f"WROTE {OUTPUT} {OUTPUT.stat().st_size}")


if __name__ == "__main__":
    main()
