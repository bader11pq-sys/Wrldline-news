"""Render the original, instrumental newsroom scores from note patterns.

Usage: python scripts/compose-shorts-music.py [slug ...] (requires numpy and ffmpeg).
With no slug every score is rendered; with one or more, only those are named.
No samples, remote services or existing songs are used, and nothing is sung.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import subprocess
import wave

import numpy as np

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "assets"

# Maqam Nahawand on D (D E F G A Bb C), written as semitones above the tonic.
# Two phrases: the first falls from the fifth and settles; the second climbs to
# the octave, touches the flat sixth and comes back down. Each phrase is 24
# beats, so a pair is twelve bars and the piece is two pairs.
NAHAWAND_A = ((0, 7, 2.5), (2.5, 5, 1), (3.5, 3, 1.5), (5, 2, 1), (6, 0, 3),
              (9.5, 3, 1), (10.5, 5, 1.5), (12, 7, 2), (14, 8, 2.5), (16.5, 7, 1.5),
              (18, 5, 1), (19, 3, 1.5), (20.5, 2, 1), (21.5, 0, 2.5))
NAHAWAND_B = ((0, 12, 2), (2, 10, 1.5), (3.5, 8, 2), (5.5, 7, 1), (6.5, 5, 2),
              (9, 7, 1.5), (10.5, 8, 2), (13, 7, 1), (14, 5, 1.5), (16, 3, 2),
              (18.5, 2, 1.5), (20, 0, 3))


def phrase(base, notes):
    return tuple((start + base, semis, length) for start, semis, length in notes)


# The oud marks the phrase, it does not keep time: a low note where a phrase
# begins and one where it lands, nothing in between.
OUD_MARKS = ((0, 0, 3), (6, 7, 2.5), (12, 3, 3), (18, 10, 2.5),
             (24, 0, 3), (30, 7, 2.5), (36, 3, 3), (42, 10, 2.5),
             (48, 0, 3), (54, 7, 2.5), (60, 3, 3), (66, 10, 2.5),
             (72, 0, 3), (78, 7, 2.5), (84, 3, 3), (90, 10, 2.5))

SCORES = (
    {
        "slug": "briefing-pulse", "bpm": 108, "bars": 20, "seed": 17,
        "chords": [(38, 53, 57, 64), (34, 50, 53, 60), (41, 48, 55, 57), (36, 52, 55, 62)],
        "motif": [(0, 2, 12), (.75, 3, 0), (1.5, 1, 12), (2.25, 2, 12), (3.5, 3, 0)],
        "rhythm": [0, 1.5, 2, 3.25], "tone": "mallet", "pad": .095, "bass": .17, "drums": .15,
    },
    {
        "slug": "analysis-desk", "bpm": 88, "bars": 20, "seed": 29,
        "chords": [(45, 55, 60, 64), (41, 52, 57, 60), (36, 55, 59, 62), (43, 53, 57, 62)],
        "motif": [(.25, 2, 12), (1.25, 3, 12), (2.75, 1, 12), (3.5, 2, 12)],
        "rhythm": [0, 2.5], "tone": "felt", "pad": .09, "bass": .137, "drums": .08,
    },
    {
        # The dossier cue Badr asked for: ney over oud and a low drone, in maqam
        # Nahawand on D, so it belongs to these pages rather than sounding like a
        # western soundtrack. Nothing is quantised hard: every note is nudged in
        # time, detuned a few cents and varied in strength, and the ney carries
        # breath noise and a vibrato that arrives after the note starts. The oud
        # only marks phrases, so there is no pulse. Drumless, nothing sung.
        "slug": "dossier-lament", "bpm": 50, "bars": 24, "seed": 83,
        "chords": [(38,), (38,), (38,), (38,)],
        "motif": (), "rhythm": [0], "tone": "oud",
        "pad": 0, "bass": .06, "drums": 0,
        "drone": 38, "tonic": 50,
        "line": phrase(0, NAHAWAND_A) + phrase(24, NAHAWAND_B) + phrase(48, NAHAWAND_A) + phrase(72, NAHAWAND_B),
        "line_gain": .19, "oud": OUD_MARKS, "oud_base": 38, "oud_gain": .07,
        "humanize": .07, "humanize_gain": .3, "detune": .06, "quality": 2,
    },
    {
        "slug": "world-in-focus", "bpm": 96, "bars": 24, "seed": 41,
        "chords": [(43, 53, 58, 62), (39, 53, 55, 58), (46, 57, 60, 65), (41, 48, 55, 60)],
        "motif": [(0, 3, 12), (1.75, 2, 12), (3.25, 1, 12)],
        "rhythm": [0, 2.75], "tone": "bell", "pad": .16, "bass": .13, "drums": .085,
    },
)


def render(score, filename):
    beat = 60 / score["bpm"]
    end = score["bars"] * 4 * beat
    mix = np.zeros((round((end + 1.3) * RATE), 2), dtype=np.float64)
    rng = np.random.default_rng(score["seed"])

    def add(start, signal, pan=0):
        first = round(start * RATE)
        last = min(first + len(signal), len(mix))
        if first >= last:
            return
        gain = np.sqrt((np.array([1 - pan, 1 + pan])) / 2)
        mix[first:last] += signal[:last - first, None] * gain

    def note(start, pitch, length, gain, voice, pan=0, echo=False):
        if score.get("humanize"):
            start = max(0.0, start + (rng.random() - .5) * score["humanize"])
            gain *= 1 + (rng.random() - .5) * score.get("humanize_gain", .25)
        if score.get("detune"):
            pitch += (rng.random() - .5) * score["detune"]
        attack, release = {
            "pad": (.58, .95), "bass": (.025, .22), "felt": (.012, .44),
            "mallet": (.006, .26), "bell": (.025, .85), "strings": (.34, 1.15),
            "sub": (.30, 1.20), "ney": (.17, .40), "oud": (.004, .55), "drone": (.85, 1.40),
        }[voice]
        if voice in score.get("attack", {}):
            attack = score["attack"][voice]
        time = np.arange(round((length + release) * RATE)) / RATE
        radians = 2 * np.pi * (440 * 2 ** ((pitch - 69) / 12)) * time
        sin = np.sin
        if voice == "pad":
            signal = .68 * sin(radians) + .22 * sin(1.003 * radians) + .1 * sin(2 * radians)
            signal *= .9 + .1 * sin(2 * np.pi * .7 * time)
        elif voice == "bass":
            signal = .75 * sin(radians) + .19 * sin(radians * 2) + .06 * sin(radians * 3)
        elif voice == "felt":
            signal = (.77 * sin(radians) + .17 * sin(radians * 2) + .06 * sin(radians * 3)) * np.exp(-time * 2.1)
        elif voice == "ney":
            # A reed with breath: vibrato that arrives after the note speaks, a
            # small slide into the pitch, and air noise riding the envelope.
            vib = 1 + .007 * np.sin(2 * np.pi * 5.1 * np.maximum(time - .35, 0))
            slide = 1 - .04 * np.exp(-time / .10)
            phase = 2 * np.pi * (440 * 2 ** ((pitch - 69) / 12)) * time * slide * vib
            breath = (np.convolve(rng.standard_normal(len(time)), np.ones(12) / 12, mode="same")
                      * (.02 + .09 * np.exp(-time / .18)))
            signal = .60 * sin(phase) + .18 * sin(2 * phase) + .08 * sin(3 * phase) + breath
        elif voice == "oud":
            # A short, woody pluck with the pick noise at the very start.
            pick = rng.standard_normal(len(time)) * .12 * np.exp(-time * 45)
            signal = ((.60 * sin(radians) + .22 * sin(radians * 2) + .11 * sin(radians * 3)
                       + .05 * sin(radians * 4)) * np.exp(-time * 2.3) + pick)
        elif voice == "drone":
            signal = .78 * sin(radians) + .16 * sin(radians * 2) + .06 * sin(radians * 3)
            signal *= .90 + .10 * sin(2 * np.pi * .33 * time)
        elif voice == "sub":
            signal = .82 * sin(radians) + .18 * sin(radians * 2)
        elif voice == "strings":
            signal = (.52 * sin(radians) + .26 * sin(radians * 2) + .13 * sin(radians * 3)
                      + .06 * sin(radians * 4) + .03 * sin(radians * 5))
            signal *= .94 + .06 * sin(2 * np.pi * 4.6 * time)
        elif voice == "mallet":
            signal = (.81 * sin(radians) + .14 * sin(radians * 2) + .05 * sin(radians * 4.02)) * np.exp(-time * 4)
        else:
            signal = .78 * sin(radians) * np.exp(-time * 1.7) + .22 * sin(radians * 2.01) * np.exp(-time * 3.7)
        envelope = np.minimum(time / attack, 1) * np.minimum(np.maximum((length + release - time) / release, 0), 1) ** 2
        signal *= envelope * gain
        add(start, signal, pan)
        if echo:
            add(start + beat * .75, signal * .18, -pan * .85)
            add(start + beat * 1.5, signal * .075, pan)

    def hit(start, kind, gain, pan=0):
        if kind == "kick":
            time = np.arange(round(.23 * RATE)) / RATE
            sig = np.sin(2 * np.pi * (47 * time + 42 * .022 * (1 - np.exp(-time / .022)))) * np.exp(-time * 19)
        else:
            time = np.arange(round((.055 if kind == "tick" else .13) * RATE)) / RATE
            noise = rng.standard_normal(len(time))
            color = np.diff(noise, prepend=noise[0]) * .22
            sig = (color + (0 if kind == "tick" else .22 * np.sin(2 * np.pi * 168 * time))) * np.exp(-time * (64 if kind == "tick" else 30))
        add(start, sig * gain * np.minimum(time / .006, 1), pan)

    ch = score["chords"]
    for bar in range(score["bars"]):
        now = bar * 4 * beat
        chord = ch[bar % len(ch)]
        last = bar == score["bars"] - 1
        swell = .70 if bar < 2 or last else (1.12 if 8 <= bar < 16 else .92)
        for j, pitch in enumerate(chord[1:]):
            note(now + j * .043, pitch, 3.65 * beat, score["pad"] * swell / 3, "pad", (j - 1) * .57)
        if score.get("drone"):
            if bar == 0:
                # One held note for the whole piece: a drone that re-attacks every
                # bar would put a slow pulse under the melody.
                note(now, score["drone"], end - now + .4, score["bass"], "drone", 0)
        elif score.get("bass_sustain"):
            note(now, chord[0], 3.85 * beat, score["bass"] * swell, "sub", 0)
        elif bar == 0 or last:
            note(now, chord[0], 2.3 * beat, score["bass"] * .75, "bass")
        else:
            for j, step in enumerate(score["rhythm"]):
                note(now + step * beat, chord[0] + (12 if j == 3 else 0), .46 * beat, score["bass"] * swell * (1 if j == 0 else .65), "bass")
                if j != 3:
                    hit(now + step * beat, "kick", score["drums"] * swell * (1 if j == 0 else .65))
            if bar > 2 and bar % 8 != 5:
                for j, step in enumerate((.5, 1, 1.5, 2.5, 3, 3.5)):
                    hit(now + step * beat, "tick", score["drums"] * (.42 if j % 3 == 0 else .24), (-1 if j % 2 == 0 else 1) * .27)
                hit(now + (2 if score["tone"] == "bell" else 3) * beat, "brush", score["drums"] * .48)
        if score.get("motif"):
            motif = score["motif"] if bar % 4 != 3 else score["motif"][:2]
            if bar == 0 or last:
                motif = [(0, 2, 12), (2, 1, 12)]
            for j, (step, degree, octave) in enumerate(motif):
                raised = 12 if score["tone"] == "mallet" and 10 <= bar <= 13 and j == 0 else 0
                note(now + step * beat, chord[degree] + octave + raised,
                     (1.1 if score["tone"] == "bell" else score.get("motif_length", .52)) * beat,
                     (.102 if j == 0 else .068) * swell, score["tone"], (-1 if j % 2 else 1) * .38, echo=True)
        for step, degree, octave in score.get("counter", ()):
            note(now + step * beat, chord[degree] + octave, 1.5 * beat,
                 score.get("counter_gain", .05) * swell, "bell", .5, echo=True)
        for step, degree, octave in score.get("strings", ()):
            note(now + step * beat, chord[degree] + octave, 2.2 * beat,
                 score.get("strings_gain", .06) * swell, "strings", -.4)

    for start_beat, semis, length in score.get("line", ()):
        note(start_beat * beat, score["tonic"] + semis, length * beat,
             score.get("line_gain", .14), "ney", 0, echo=True)
    for start_beat, semis, length in score.get("oud", ()):
        note(start_beat * beat, score.get("oud_base", 38) + semis, length * beat,
             score.get("oud_gain", .09), "oud", .3)

    timeline = np.arange(len(mix)) / RATE
    if score.get("air"):
        # A quiet high band under the whole piece: the room, not an instrument.
        grain = np.random.default_rng(score["seed"] + 7).standard_normal(len(mix))
        span = max(2, round(RATE / 3500))
        band = grain - np.convolve(grain, np.ones(span) / span, mode="same")
        room = .6 + .4 * np.sin(2 * np.pi * timeline / 11.0)
        mix += (band * score["air"] * room)[:, None]
    fades = np.minimum(1, timeline / .44) * np.minimum(1, np.maximum(0, (end + .83 - timeline) / 1.75))
    samples = np.clip(mix * fades[:, None] * 1.2, -1, 1)
    with wave.open(str(filename), "wb") as wav:
        wav.setparams((2, 2, RATE, len(samples), "NONE", "not compressed"))
        wav.writeframes(np.rint(samples * 32767).astype("<i2").tobytes())


def encode(wav, output, quality=5):
    profile = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(wav), "-af", "loudnorm=I=-22.5:TP=-3:LRA=9:print_format=json", "-f", "null", "-"],
        check=True, capture_output=True, text=True).stderr
    meter, _ = json.JSONDecoder().raw_decode(profile[profile.rfind("{"):])
    gain = min(-22.5 - float(meter["input_i"]), -3 - float(meter["input_tp"]))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-af", f"volume={gain:.2f}dB", "-q:a", str(quality), "-codec:a", "libmp3lame", str(output)], check=True)


if __name__ == "__main__":
    import sys

    wanted = set(sys.argv[1:])
    unknown = wanted - {score["slug"] for score in SCORES}
    if unknown:
        raise SystemExit(f"unknown score: {', '.join(sorted(unknown))}")
    with TemporaryDirectory() as tmp:
        wav = Path(tmp) / "score.wav"
        for score in SCORES:
            if wanted and score["slug"] not in wanted:
                continue
            render(score, wav)
            output = OUT / f"shorts-news-{score['slug']}.mp3"
            encode(wav, output, score.get("quality", 5))
            print(f"{output.name}: {output.stat().st_size // 1024} KiB")
