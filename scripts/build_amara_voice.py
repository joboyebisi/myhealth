"""Build the spaced British Amara consultation. Not part of the app runtime."""

import asyncio
import subprocess
from pathlib import Path

import edge_tts
import imageio_ffmpeg

FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
ROOT = Path(__file__).resolve().parents[1] / "apps" / "web" / "public" / "demo"
TMP = ROOT / "_voice_build"

ELENA = ("en-GB-SoniaNeural", "-8%", "-3Hz")
AMARA = ("en-GB-LibbyNeural", "-5%", "+0Hz")

LINES = [
    (*ELENA, "Good morning."),
    (*ELENA, "Before we go any further, I am just confirming your NHS number. Nine four three. Four seven six. Five nine one nine."),
    (*ELENA, "Your home blood pressure this week was one hundred and forty-eight over eighty-eight, and your heart rate is seventy-eight."),
    (*AMARA, "Morning, doctor."),
    (*AMARA, "The right knee still aches on the stairs."),
    (*AMARA, "I was going to buy Nurofen at the pharmacy."),
    (*ELENA, "Please do not take Nurofen, and do not take ibuprofen."),
    (*ELENA, "You already take apixaban."),
    (*ELENA, "Ibuprofen raises your bleeding risk, and it can strain your kidneys."),
    (*AMARA, "I will leave Nurofen on the shelf."),
    (*AMARA, "Should I keep taking the bisoprolol?"),
    (*ELENA, "Yes."),
    (*ELENA, "Continue apixaban, five milligrams, twice a day."),
    (*ELENA, "Continue bisoprolol, two point five milligrams, each morning."),
    (*ELENA, "Continue ramipril, five milligrams, each morning."),
    (*ELENA, "We will repeat the kidney blood test in two weeks."),
    (*ELENA, "If you get chest pain, severe breathlessness, or sudden facial weakness, call nine nine nine."),
]


def ffmpeg(*args: str) -> None:
    subprocess.check_call([FFMPEG, "-y", *args], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def silence(path: Path, seconds: str) -> None:
    ffmpeg("-f", "lavfi", "-i", "anullsrc=r=24000:cl=mono", "-t", seconds, str(path))


async def main() -> None:
    TMP.mkdir(exist_ok=True)
    pieces: list[Path] = []
    previous: str | None = None
    for index, (voice, rate, pitch, text) in enumerate(LINES):
        mp3 = TMP / f"{index:02d}.mp3"
        wav = TMP / f"{index:02d}.wav"
        await edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).save(str(mp3))
        ffmpeg("-i", str(mp3), "-ar", "24000", "-ac", "1", str(wav))
        if previous is not None:
            gap = TMP / f"gap-{index:02d}.wav"
            silence(gap, "0.90" if voice != previous else "0.48")
            pieces.append(gap)
        pieces.append(wav)
        previous = voice
    lead = TMP / "lead.wav"
    tail = TMP / "tail.wav"
    silence(lead, "0.35")
    silence(tail, "0.45")
    listing = TMP / "list.txt"
    ordered = [lead, *pieces, tail]
    listing.write_text("".join(f"file '{path.as_posix()}'\n" for path in ordered), encoding="utf-8")
    output = ROOT / "sample-visit.wav"
    ffmpeg("-f", "concat", "-safe", "0", "-i", str(listing), "-c:a", "pcm_s16le", str(output))
    print(f"WROTE {output.stat().st_size}")


if __name__ == "__main__":
    asyncio.run(main())
