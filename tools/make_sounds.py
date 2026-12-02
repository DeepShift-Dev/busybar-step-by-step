#!/usr/bin/env python3
"""
Draws the app's two sounds of its own: python3 tools/make_sounds.py

  edge    a soft low note: a turn of the wheel that goes no further (the fewest or most minutes, a step moved to an
          end) or a press that does nothing on a question
  remind  two soft falling notes: a step is still running over its time (the "Late reminder" setting, every 3 min)

The other sounds are the BUSY Bar's own and need no file. A .snd is raw 16-bit little-endian mono PCM at 44100 Hz
with no header. LEVEL and REMIND_LEVEL set how loud they are: the "soft" range of the BUSY Bar apps, -24 to -17 dBFS at its
loudest 100 ms (check with .tools/sound_levels.py).
"""
import math
import struct
from pathlib import Path

RATE = 44100
OUT = Path(__file__).resolve().parent.parent / "src/sounds"
LEVEL = 0.40
REMIND_LEVEL = 0.16
SECONDS = 0.09


def tone(hz, seconds, decay, wave):
    out = []
    for i in range(int(RATE * seconds)):
        t = i / RATE
        phase = (t * hz) % 1.0
        x = math.sin(2 * math.pi * phase) if wave == "sine" else 4 * abs(phase - 0.5) - 1
        env = min(1.0, t / 0.004) * math.exp(-t * decay)
        out.append(x * env)
    return out


def edge():
    """One round, low note (A3 over A2) that fades out quickly."""
    high = tone(220, SECONDS, 22.0, "tri")
    low = tone(110, SECONDS, 26.0, "sine")
    mixed = [0.67 * a + 0.33 * b for a, b in zip(high, low)]
    peak = max(abs(x) for x in mixed)
    return [x / peak * LEVEL for x in mixed]


def remind():
    """Two round notes, E5 then C5, each ringing out gently: a calmer call than the chime when the time is up."""
    gap = [0.0] * int(RATE * 0.06)
    first = tone(659.25, 0.32, 9.0, "sine")
    second = tone(523.25, 0.45, 7.0, "sine")
    notes = first + gap + second
    peak = max(abs(x) for x in notes)
    return [x / peak * REMIND_LEVEL for x in notes]


def write(name, samples):
    OUT.mkdir(parents=True, exist_ok=True)
    data = b"".join(struct.pack("<h", int(max(-1.0, min(1.0, x)) * 32767)) for x in samples)
    (OUT / f"{name}.snd").write_bytes(data)


if __name__ == "__main__":
    write("edge", edge())
    write("remind", remind())
