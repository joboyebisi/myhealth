"""Spoken walkthrough for the myHealth demo. Not part of the app runtime."""

import asyncio
import subprocess
from pathlib import Path

import edge_tts
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
ROOT = Path(__file__).resolve().parents[1] / "docs" / "demo"
TMP = ROOT / "_voice_build"

VOICE = "en-GB-SoniaNeural"
RATE = "-6%"
PITCH = "-2Hz"

# Short spoken lines, with a longer breath between sections.
SECTIONS = [
    [
        "This is myHealth.",
        "A clinician signs in with their own email.",
        "Their clinic list starts empty. No one else's patients are waiting there.",
    ],
    [
        "They add a patient, using the email that patient already uses for myHealth.",
        "During the visit, the consultation is captured.",
        "The notes keep the medicine names, the doses, and the warning.",
    ],
    [
        "myHealth drafts the care plan.",
        "The clinician reads it, then signs it.",
        "The signed plan goes only to that patient's account.",
    ],
    [
        "The patient signs in on their own.",
        "They see a plain letter, today's doses, and a pharmacy check before they collect anything new.",
        "If it sounds like an emergency, the app does not ask a model. It tells them to call nine nine nine.",
    ],
    [
        "The clinician signs off.",
        "The patient leaves with the plan.",
    ],
]


def ffmpeg(*args: str) -> None:
    subprocess.check_call([FFMPEG, "-y", *args], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def silence(path: Path, seconds: str) -> None:
    ffmpeg("-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", seconds, str(path))


async def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    TMP.mkdir(exist_ok=True)
    script_path = ROOT / "narration.txt"
    script_path.write_text(
        "\n\n".join(" ".join(lines) for lines in SECTIONS) + "\n",
        encoding="utf-8",
    )
    pieces: list[Path] = []
    index = 0
    for section_index, lines in enumerate(SECTIONS):
        if section_index:
            gap = TMP / f"section-{section_index:02d}.wav"
            silence(gap, "1.15")
            pieces.append(gap)
        for line_index, text in enumerate(lines):
            mp3 = TMP / f"{index:02d}.mp3"
            wav = TMP / f"{index:02d}.wav"
            await edge_tts.Communicate(text, VOICE, rate=RATE, pitch=PITCH).save(str(mp3))
            ffmpeg("-i", str(mp3), "-ar", "24000", "-ac", "1", str(wav))
            if line_index:
                breath = TMP / f"breath-{index:02d}.wav"
                silence(breath, "0.62")
                pieces.append(breath)
            pieces.append(wav)
            index += 1
    lead = TMP / "lead.wav"
    tail = TMP / "tail.wav"
    silence(lead, "0.40")
    silence(tail, "0.70")
    listing = TMP / "list.txt"
    ordered = [lead, *pieces, tail]
    listing.write_text("".join(f"file '{path.as_posix()}'\n" for path in ordered), encoding="utf-8")
    output = ROOT / "myhealth-demo-narration.wav"
    ffmpeg("-f", "concat", "-safe", "0", "-i", str(listing), "-c:a", "pcm_s16le", str(output))
    print(f"WROTE {output}")


if __name__ == "__main__":
    asyncio.run(main())
