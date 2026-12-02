#!/usr/bin/env python3
"""
Draws Step by Step's pictures: every .anim under src/animations, and the two app icons in src/appmeta. The step icons
are 12x14; burst.anim, the shower of stars over "All done!", covers the whole 72x16 display.

    python3 tools/make_art.py [--sheets <folder>] [--app-icons] [--icon-preview <file.png>]

Every icon is drawn by this code, pixel by pixel, and loops without a seam. The frames are packed with the BUSY Bar
firmware's own encoder (scripts/seq2anim.py of github.com/busy-app/busybar-firmware), so the script needs those
scripts and Pillow:

    BUSY_FIRMWARE_SCRIPTS=<path to busybar-firmware/scripts> python3 tools/make_art.py

--sheets also writes each animation as one enlarged picture, a frame after another, to look at without a bar.

Why animation files: the firmware plays a .anim by itself, 25 frames a second, while the app only names the file.
Redrawing a picture from the app's JavaScript would cost a request to the bar for every frame.
"""

import json
import math
import random
import os
import sys
import tempfile
import types
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
APP = HERE.parent
ENCODER = Path(os.environ.get("BUSY_FIRMWARE_SCRIPTS", APP.parent / ".tools/firmware-encoder/scripts"))
OUT = APP / "src/animations"

FPS = 25
WIDTH, HEIGHT = 12, 14
DISPLAY_WIDTH, DISPLAY_HEIGHT = 72, 16

CLEAR = (0, 0, 0, 0)
COLORS = {
    "W": "#FFFFFF", "w": "#C8D4E8", "Y": "#FFE040", "y": "#FFA020", "L": "#FFF6B0",
    "B": "#40A0FF", "b": "#2060C0", "M": "#60F0C0", "C": "#80E8FF",
    "T": "#FF6090", "t": "#C03060", "O": "#FFB040", "o": "#C07010",
    "G": "#40E070", "g": "#209040", "K": "#FFD040", "k": "#C08010",
    "S": "#A0B0C0", "s": "#607080",
    "P": "#B080FF", "R": "#FF5050", "r": "#C02020",
}


def color(letter):
    h = COLORS[letter].lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


class Frame:
    """One frame: a grid of letters, '.' for nothing (see through). An icon's size unless told otherwise."""

    def __init__(self, width=WIDTH, height=HEIGHT):
        self.width, self.height = width, height
        self.cells = [["."] * width for _ in range(height)]

    def dot(self, x, y, letter):
        if 0 <= x < self.width and 0 <= y < self.height:
            self.cells[y][x] = letter
        return self

    def rows(self, text, dx=0, dy=0):
        """Paints a picture written as rows of letters; '.' leaves what is there."""
        for y, row in enumerate(text.strip("\n").split("\n")):
            for x, letter in enumerate(row):
                if letter != ".":
                    self.dot(x + dx, y + dy, letter)
        return self

    def image(self):
        im = Image.new("RGBA", (self.width, self.height), CLEAR)
        for y, row in enumerate(self.cells):
            for x, letter in enumerate(row):
                if letter != ".":
                    im.putpixel((x, y), color(letter))
        return im


def sparkle(frame, x, y, size, letter="W"):
    """A twinkle: size 1 is a dot, 2 a plus, 3 a four-pointed star."""
    if size <= 0:
        return
    frame.dot(x, y, letter)
    if size >= 2:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            frame.dot(x + dx, y + dy, letter)
    if size >= 3:
        for dx, dy in ((2, 0), (-2, 0), (0, 2), (0, -2)):
            frame.dot(x + dx, y + dy, "L")


def twinkle(t, start, hold=4):
    """How big a twinkle that starts at frame `start` is at frame t: it grows, holds and shrinks."""
    steps = [1, 2, 3, 3, 2, 1]
    i = (t - start) // hold
    return steps[i] if 0 <= i < len(steps) else 0


# ---------------------------------------------------------------- the icons


def sun():
    """The sun shining: its rays reach out along the compass points, then along the diagonals."""
    frames = []
    for t in range(40):
        f = Frame()
        phase = t // 10                        # 0 compass, 1 rest, 2 diagonals, 3 rest
        far = phase == 0
        for x, y in ((5, 2), (5, 10), (1, 6), (9, 6)):
            f.dot(x, y, "y")
        if far:
            for x, y in ((5, 1), (5, 11), (0, 6), (10, 6)):
                f.dot(x, y, "y")
        for x, y in ((2, 3), (8, 3), (2, 9), (8, 9)):
            f.dot(x, y, "y")
        if phase == 2:
            for x, y in ((1, 2), (9, 2), (1, 10), (9, 10)):
                f.dot(x, y, "y")
        f.rows("""
yYYYy
YYYYY
YYYYY
YYYYY
yYYYy
""", 3, 4)
        f.dot(6, 5, "L" if phase in (0, 2) else "Y")
        frames.append(f)
    return frames, []


def brush():
    """Brushing teeth: the brush goes back and forth across a tooth, and foam comes and goes."""
    frames = []
    for t in range(24):
        f = Frame()
        f.rows("""
.WWW..WWw.
WWWWWWWWWw
WWWWWWWWWw
WWWWWWWWWw
.WWWWWWWw.
.WWW..WWw.
.WWW..WWw.
.WW....Ww.
""", 1, 6)
        at = round(2.5 + 2.5 * math.sin(2 * math.pi * t / 24))      # 0..5
        for x in range(at, at + 4):
            f.dot(x, 3, "b").dot(x, 4, "M").dot(x, 5, "M")
        for x in range(at + 4, WIDTH):
            f.dot(x, 3, "B")
        if t % 8 < 4:
            f.dot(at - 1 if at > 0 else at + 4, 5, "C")
        if t % 12 < 5:
            f.dot((at + 5) % WIDTH, 1 + (t % 12) // 3, "C")
        frames.append(f)
    return frames, []


def shirt():
    """Getting dressed: a shirt whose cloth ripples from the shoulders down."""
    picture = """
..TT...TT..
.TTTtttTTT.
TTTTTTTTTTT
TTTTTTTTTTT
TT.TTTTT.TT
...TTTTT...
...TTTTT...
...TTTTT...
...TTTTT...
...TTTTT...
...ttttt...
""".strip("\n").split("\n")
    frames = []
    for t in range(30):
        f = Frame()
        for y, row in enumerate(picture):
            # The lower the row, the freer the cloth: the ripple grows down the shirt.
            sway = round((y / 10) * 1.2 * math.sin(2 * math.pi * t / 30 - y * 0.7)) if y >= 4 else 0
            for x, letter in enumerate(row):
                if letter != ".":
                    f.dot(x + sway, y + 1, letter)
        frames.append(f)
    return frames, []


def bowl():
    """Breakfast: a bowl with steam rising from it."""
    frames = []
    for t in range(24):
        f = Frame()
        f.rows("""
WWWWWWWWWWW
WOOOOOOOOOw
.WWWWWWWWw.
.WWWWWWWWw.
..WWWWWWw..
...wwwww...
""", 0, 8)
        rise = t // 4                                               # one step up every 4 frames, 6 steps a loop
        for column, x in enumerate((2, 5, 8)):
            for y in range(0, 7):
                wave = (y + rise + column * 2) % 6
                if wave < 3:
                    lean = 1 if (y + rise + column) % 4 < 2 else 0
                    f.dot(x + lean, y, "S" if y >= 3 else "s")
        frames.append(f)
    return frames, []


CHECK = """
..........GG
.........GGG
........GGG.
.......GGG..
GG....GGG...
GGG..GGG....
.GGGGGG.....
..GGGG......
...GG.......
"""


def check():
    """A step done: a tick, with a sparkle at its tip now and then."""
    frames = []
    for t in range(60):
        f = Frame().rows(CHECK, 0, 3)
        sparkle(f, 10, 2, twinkle(t, 30, 4))
        frames.append(f)
    return frames, []


def star():
    """All done: a star that glows, with twinkles around it."""
    frames = []
    for t in range(54):
        f = Frame().rows("""
.....K.....
.....K.....
....KKK....
KKKKKKKKKKK
.KKKKKKKKK.
..KKKKKKK..
..KKKKKKK..
.KKKK.KKKK.
.KKK...KKK.
.K.......K.
""", 0, 2)
        glow = (t // 6) % 9                                         # a highlight that runs down the star
        for x in range(WIDTH):
            y = glow + 2
            if 0 <= y < HEIGHT and f.cells[y][x] == "K":
                f.dot(x, y, "L")
        for at, (x, y) in ((0, (1, 2)), (18, (10, 1)), (36, (10, 12))):
            size = twinkle(t, at, 3)
            if size:
                sparkle(f, x, y, min(size, 2))
        frames.append(f)
    return frames, []


# ---------------------------------------------------------------- the shower of stars


BURST_FRAMES = 50                 # two seconds; the last frames are empty, so nothing is left when it stops
BURST_FROM = (6, 7)               # the middle of the star icon, where the shower starts
BURST_PIECES = 56
GRAVITY = 0.08                    # pixels per frame per frame
DRAG = 0.96
CONFETTI = "KYGBTPCWO"


def burst():
    """All done: confetti and sparkles thrown out of the star, across the words, falling away. Played once."""
    rng = random.Random(7)                                          # the same shower every time the script runs
    pieces = []
    for i in range(BURST_PIECES):
        angle = math.radians(rng.uniform(-70, 30))                  # mostly to the right and up, over the words
        speed = rng.uniform(1.4, 4.8)
        pieces.append({
            "x": float(BURST_FROM[0]), "y": float(BURST_FROM[1]),
            "vx": math.cos(angle) * speed, "vy": math.sin(angle) * speed - 0.6,
            "letter": CONFETTI[i % len(CONFETTI)],
            "spark": i % 4 == 0,                                    # one in four is a twinkling star, not a scrap
            "start": rng.randrange(0, 6),                           # not all at once: a little burst, not a block
        })
    twinkles = [(rng.randrange(18, 70), rng.randrange(2, 14), rng.randrange(6, 36)) for _ in range(10)]
    frames = []
    for t in range(BURST_FRAMES):
        f = Frame(DISPLAY_WIDTH, DISPLAY_HEIGHT)
        for p in pieces:
            age = t - p["start"]
            if age < 0:
                continue
            x, y = round(p["x"]), round(p["y"])
            if p["spark"]:
                sparkle(f, x, y, 2 if (age // 3) % 2 == 0 else 1, "L")
            else:
                f.dot(x, y, p["letter"])
            p["x"] += p["vx"]
            p["y"] += p["vy"]
            p["vx"] *= DRAG
            p["vy"] = p["vy"] * DRAG + GRAVITY
        for x, y, at in twinkles:                                   # stars that wink on and off over the words
            sparkle(f, x, y, twinkle(t, at, 2), "W")
        frames.append(f)
    return frames, []


SCENES = {"burst": burst}


def still(picture, dx, dy):
    return Frame().rows(picture, dx, dy)


def wave(t, period, amount=1.0):
    return round(amount * math.sin(2 * math.pi * t / period))


def shine(frame, t, period, letters, to="L"):
    """A highlight that runs across the picture from the top left to the bottom right, once a period."""
    at = (t % period) - 4
    for y in range(HEIGHT):
        for x in range(WIDTH):
            if x + y == at * 2 and frame.cells[y][x] in letters:
                frame.dot(x, y, to)


BAG = """
...oooo...
..o....o..
.OOOOOOOO.
.OOOOOOOO.
.OOooooOO.
.OOoKKoOO.
.OOooooOO.
.OOOOOOOO.
.OOOOOOOO.
..OOOOOO..
"""


def bag():
    """Packing a bag: it hops, and its buckle glints."""
    frames = []
    for t in range(40):
        hop = -1 if t % 20 < 4 else 0
        f = still(BAG, 1, 3 + hop)
        if 24 <= t < 32:
            f.dot(5, 8 + hop, "L").dot(6, 8 + hop, "L")
        frames.append(f)
    return frames, []


SHOE = """
....BBB.....
...BBBB.....
...BBBBW....
..BBBBBWW...
.BBBBBBBBBB.
BBBBBBBBBBBB
WWWWWWWWWWWW
"""


def shoe():
    """Shoes on: the shoe taps its toe."""
    frames = []
    for t in range(30):
        up = t % 15 < 5
        f = Frame()
        for y, row in enumerate(SHOE.strip("\n").split("\n")):
            for x, letter in enumerate(row):
                if letter != ".":
                    f.dot(x, y + 5 - (1 if up and x >= 7 else 0), letter)
        if not up and t % 15 < 8:
            f.dot(10, 12, "s").dot(11, 13, "s")
        frames.append(f)
    return frames, []


KEY = """
..KKK.......
.K...K......
.K...KKKKKKK
.K...K...K.K
..KKK.......
"""


def key():
    """Keys: the key swings a little and a glint runs along it."""
    frames = []
    for t in range(40):
        f = still(KEY, 0, 5 + wave(t, 20))
        shine(f, t, 40, "K")
        frames.append(f)
    return frames, []


WALLET = """
.oooooooooo.
oOOOOOOOOOOo
oOOOOOOOOOOo
oOOOOOOooooo
oOOOOOOoKKoo
oOOOOOOooooo
oOOOOOOOOOOo
.oooooooooo.
"""


def wallet():
    """Wallet: its clasp glints."""
    frames = []
    for t in range(50):
        f = still(WALLET, 0, 3)
        sparkle(f, 9, 7, min(2, twinkle(t, 20, 4)))
        frames.append(f)
    return frames, []


def phone():
    """Phone: a message scrolls up its screen."""
    frames = []
    for t in range(32):
        f = still("""
ssssssss
sCCCCCCs
sCCCCCCs
sCCCCCCs
sCCCCCCs
sCCCCCCs
sCCCCCCs
sCCCCCCs
sCCCCCCs
ssswwsss
ssssssss
""", 2, 2)
        line = 9 - (t // 4)
        for y in (line, line + 3):
            if 3 <= y <= 9:
                for x in range(4, 8):
                    f.dot(x, y, "W")
        frames.append(f)
    return frames, []


def pill():
    """Medicine: a capsule that rocks, with a glint."""
    frames = []
    for t in range(40):
        f = still("""
..TTTTWWWW..
.TTTTTWWWWW.
.TTTTTWWWWW.
..TTTTWWWW..
""", 0, 5 + wave(t, 20))
        shine(f, t, 40, "TW")
        frames.append(f)
    return frames, []


def drop():
    """Water: a drop falls and splashes."""
    frames = []
    for t in range(30):
        f = Frame()
        fall = min(t // 2, 4)
        if t < 18:
            f.rows("""
...C...
..CCC..
..CCC..
.CCCCC.
.CWCCC.
.CWCCC.
..CCC..
""", 2, fall)
        else:
            wide = min((t - 18) // 3, 3)
            f.rows("CCCCC", 3, 12)
            f.dot(3 - wide, 11, "C").dot(8 + wide, 11, "C")
            if wide >= 1:
                f.dot(5, 9 - wide, "C")
        f.rows("bbbbbbbbbb", 1, 13)
        frames.append(f)
    return frames, []


def broom():
    """Tidying: a broom sweeps and dust flies."""
    frames = []
    for t in range(24):
        at = wave(t, 24, 1.5)
        f = still("""
.......o
......o.
.....o..
....o...
...o....
.KKKK...
KKKKKK..
KyKyKy..
KyKyKy..
""", 2 + at, 2)
        if t % 12 < 6:
            f.dot(1 + (t % 12) // 2, 12, "s").dot(10 - (t % 12) // 3, 11, "s")
        frames.append(f)
    return frames, []


def book():
    """Reading: a book whose cover glints and whose ribbon sways."""
    frames = []
    for t in range(48):
        f = still("""
.BBBBBBBB.
bBBBBBBBBB
bBBWWWWBBB
bBBBBBBBBB
bBBBBBBBBB
bBBBBBBBBB
bBBBBBBBBB
bwwwwwwwww
.bbbbbbbbb
""", 1, 2)
        shine(f, t, 48, "B")
        sway = wave(t, 24)
        f.dot(8, 11, "T").dot(8 + (1 if sway > 0 else 0), 12, "T").dot(8 + sway, 13, "T")
        frames.append(f)
    return frames, []


def pencil():
    """Work: a pencil writes a line."""
    frames = []
    for t in range(36):
        jig = 1 if t % 6 < 3 else 0
        along = t // 6                                              # the line grows, then starts again
        f = still("""
.......TT
......TTT
.....YYT.
....YYY..
...YYY...
..YYY....
.oYY.....
.oo......
s........
""", 2 + along // 2, 2 - jig)
        for x in range(0, 2 + along):
            f.dot(x, 12, "s")
        frames.append(f)
    return frames, []


def moon():
    """Bedtime: a moon, with stars that come and go."""
    frames = []
    for t in range(60):
        f = still("""
...YYY..
..YYY...
.YYY....
.YYY....
.YYY....
.YYYY...
..YYYYYY
...YYYY.
""", 1, 3)
        sparkle(f, 9, 3, min(2, twinkle(t, 0, 5)))
        sparkle(f, 10, 8, min(2, twinkle(t, 30, 5)))
        frames.append(f)
    return frames, []


def cup():
    """A break: a warm mug, steaming."""
    frames = []
    for t in range(24):
        f = still("""
WWWWWWW...
WoooooWWW.
WWWWWWW.W.
WWWWWWWWW.
WWWWWWW...
.WWWWW....
""", 1, 8)
        rise = t // 4
        for column, x in enumerate((2, 5)):
            for y in range(1, 7):
                if (y + rise + column * 3) % 6 < 3:
                    f.dot(x + (1 if (y + rise + column) % 4 < 2 else 0), y, "S" if y >= 4 else "s")
        frames.append(f)
    return frames, []


def person():
    """Stand up and move: a figure stretching its arms up and down."""
    frames = []
    for t in range(30):
        up = t % 30 < 15
        f = still("""
...YY...
...YY...
..BBBB..
..BBBB..
...BB...
...BB...
..B..B..
.B....B.
""", 2, 4)
        if up:
            f.dot(3, 5, "B").dot(2, 4, "B").dot(8, 5, "B").dot(9, 4, "B")
        else:
            f.dot(3, 7, "B").dot(2, 8, "B").dot(8, 7, "B").dot(9, 8, "B")
        frames.append(f)
    return frames, []


def breath():
    """Breathe: a ring that grows as you breathe in and shrinks as you breathe out."""
    frames = []
    for t in range(100):
        size = 2 + 3 * (1 - math.cos(2 * math.pi * t / 100)) / 2    # 2..5
        f = Frame()
        for y in range(HEIGHT):
            for x in range(WIDTH):
                d = math.hypot(x - 5.5, y - 6.5)
                if abs(d - size) < 0.6:
                    f.dot(x, y, "C")
        frames.append(f)
    return frames, []


def arrow():
    """What comes next: an arrow that keeps moving on."""
    frames = []
    for t in range(24):
        f = still("""
.....G..
......G.
GGGGGGGG
......G.
.....G..
""", (t // 4) % 5, 5)
        frames.append(f)
    return frames, []


def door():
    """Out the door: the door opens on daylight and closes again."""
    frames = []
    for t in range(60):
        gap = (0, 0, 1, 2, 3, 3, 3, 2, 1, 0)[(t // 6) % 10]
        f = still("""
oooooooo
o......o
o......o
o......o
o......o
o......o
o......o
o......o
o......o
""", 2, 3)
        for y in range(4, 12):
            for x in range(3, 9):
                f.dot(x, y, "L" if x >= 9 - gap else "O")
        if gap < 3:
            f.dot(8 - gap - 1 if gap else 7, 8, "K")
        frames.append(f)
    return frames, []


def dot():
    """Any other step: a quiet beacon."""
    frames = []
    for t in range(50):
        f = still("""
.BBBB.
BBBBBB
BBBBBB
BBBBBB
BBBBBB
.BBBB.
""", 3, 4)
        f.dot(7, 5, "C")
        ring = t // 5
        if ring < 3:
            for x, y in ((5, 2 - ring), (6, 2 - ring), (5, 11 + ring), (6, 11 + ring), (1 - ring, 6), (1 - ring, 7), (10 + ring, 6), (10 + ring, 7)):
                f.dot(x, y, "b")
        frames.append(f)
    return frames, []


def tub():
    """A bath: a tub with bubbles rising from the water."""
    frames = []
    for t in range(36):
        f = still("""
WWWWWWWWWWWW
wCCCCCCCCCCw
.WWWWWWWWWW.
.WWWWWWWWWW.
..WWWWWWWW..
..s......s..
""", 0, 8)
        for start, x in ((0, 3), (12, 7), (24, 9)):
            up = (t - start) % 36
            if up < 18:
                f.dot(x + (1 if (up // 6) % 2 else 0), 6 - up // 3, "C")
        frames.append(f)
    return frames, []


def bed():
    """Making the bed, or going to it: a bed, with sleep drifting up from the pillow."""
    frames = []
    for t in range(48):
        f = still("""
o...........
o...........
oWWW........
oWWWBBBBBBBB
oooooooooooo
o..........o
""", 0, 8)
        rise = t // 6                                               # 0..7
        if rise < 6:
            x, y = 4 + rise, 6 - rise
            f.dot(x, y, "S").dot(x + 1, y, "S").dot(x + 1, y + 1, "S").dot(x, y + 2, "S").dot(x + 1, y + 2, "S")
        frames.append(f)
    return frames, []


def paw():
    """Feeding a pet: a paw print whose toes tap one after another."""
    toes = (((0, 2), (1, 2), (0, 3), (1, 3)), ((2, 0), (3, 0), (2, 1), (3, 1)),
            ((6, 0), (7, 0), (6, 1), (7, 1)), ((8, 2), (9, 2), (8, 3), (9, 3)))
    frames = []
    for t in range(40):
        f = still("""
..OO..OO..
..OO..OO..
OO......OO
OO.OOOO.OO
..OOOOOO..
..OOOOOO..
...OOOO...
""", 1, 4)
        lit = t // 5
        if lit < 4:
            for x, y in toes[lit]:
                f.dot(x + 1, y + 4, "L")
        frames.append(f)
    return frames, []


def note():
    """Music practice: a pair of notes that sways, with a small one drifting off."""
    frames = []
    for t in range(40):
        f = still("""
...PPPPPP
...P....P
...P....P
...P....P
.PPP..PPP
PPPP.PPPP
.PP...PP.
""", 1, 5 + wave(t, 20))
        drift = t // 5
        if drift < 5:
            f.dot(10, 4 - drift, "C").dot(11, 4 - drift, "C").dot(10, 5 - drift, "C")
        frames.append(f)
    return frames, []


def apple():
    """A snack: an apple with a glint, its leaf stirring."""
    frames = []
    for t in range(40):
        f = still("""
..RRR.RRR.
.RRRRRRRRR
.RWRRRRRRR
.RRRRRRRRr
.RRRRRRRRr
..RRRRRRr.
...RR.RR..
""", 1, 5)
        lean = 1 if t % 20 < 10 else 0
        f.dot(6, 4, "g").dot(6 + lean, 3, "G").dot(7 + lean, 3, "G").dot(7 + lean, 2, "G")
        shine(f, t, 40, "R")
        frames.append(f)
    return frames, []


def plus():
    """Add a step: a plus that pulses."""
    frames = []
    for t in range(30):
        big = t % 30 < 15
        f = Frame()
        reach = 4 if big else 3
        for d in range(-reach, reach + 1):
            for w in (0, 1):
                f.dot(5 + d + (1 if d >= 0 else 0) - (0 if d >= 0 else 0), 6 + w, "G")
                f.dot(5 + w, 6 + d + (1 if d >= 0 else 0), "G")
        frames.append(f)
    return frames, []


def cross():
    """Remove a step: a cross that pulses."""
    frames = []
    for t in range(30):
        reach = 4 if t % 30 < 15 else 3
        f = Frame()
        for d in range(-reach, reach + 1):
            for w in (0, 1):
                f.dot(5 + d + w, 7 + d, "R")
                f.dot(5 + d + w, 7 - d, "R")
        frames.append(f)
    return frames, []


ICONS = {
    "sun": sun, "brush": brush, "shirt": shirt, "bowl": bowl, "check": check, "star": star,
    "bag": bag, "shoe": shoe, "key": key, "wallet": wallet, "phone": phone, "pill": pill, "drop": drop,
    "broom": broom, "book": book, "pencil": pencil, "moon": moon, "cup": cup, "person": person,
    "breath": breath, "arrow": arrow, "door": door, "dot": dot,
    "tub": tub, "bed": bed, "paw": paw, "note": note, "apple": apple, "plus": plus, "cross": cross,
}

# ---------------------------------------------------------------- packing


def encoder():
    """The firmware's converter. Its command line part wants colorlog, which the converter itself does not use."""
    sys.modules.setdefault("colorlog", types.ModuleType("colorlog"))
    sys.path.insert(0, str(ENCODER))
    try:
        from seq2anim import BSBAnimConverter
    except ImportError as e:
        raise SystemExit(f"The firmware's encoder was not found in {ENCODER} ({e}). Set BUSY_FIRMWARE_SCRIPTS.")
    return BSBAnimConverter()


def save_anim(convert, name, frames, sections):
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.anim"
    with tempfile.TemporaryDirectory(prefix="routine-art-") as tmp:
        folder = Path(tmp)
        for i, frame in enumerate(frames):
            frame.image().save(folder / f"frame_{i}.png")
        meta = {"fps": FPS, "color_mode": "argb8888", "sections": [{"name": n, "start": a, "end": b} for n, a, b in sections]}
        (folder / "meta.json").write_text(json.dumps(meta))
        convert.convert_dir(folder, path)
    print(f"  {path.relative_to(APP)}: {len(frames)} frames, {path.stat().st_size} bytes")


def save_sheet(folder, name, frames, scale=8, step=2):
    """Every `step`-th frame side by side on black, enlarged."""
    shown = frames[::step]
    w, h = frames[0].width, frames[0].height
    per_row = max(1, 12 * WIDTH // w)
    rows = math.ceil(len(shown) / per_row)
    sheet = Image.new("RGBA", (per_row * (w + 1) * scale, rows * (h + 1) * scale), (0, 0, 0, 255))
    for i, frame in enumerate(shown):
        im = frame.image().resize((w * scale, h * scale), Image.NEAREST)
        sheet.alpha_composite(im, ((i % per_row) * (w + 1) * scale, (i // per_row) * (h + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / f"{name}.png")


def save_overview(folder, drawn, scale=6, shown=6):
    """Every icon on one sheet: a row each, `shown` frames spread over its loop."""
    sheet = Image.new("RGBA", (shown * (WIDTH + 1) * scale, len(drawn) * (HEIGHT + 1) * scale), (0, 0, 0, 255))
    for row, frames in enumerate(drawn.values()):
        for i in range(shown):
            im = frames[i * len(frames) // shown].image().resize((WIDTH * scale, HEIGHT * scale), Image.NEAREST)
            sheet.alpha_composite(im, (i * (WIDTH + 1) * scale, row * (HEIGHT + 1) * scale))
    folder.mkdir(parents=True, exist_ok=True)
    sheet.save(folder / "overview.png")


# The app's icons in the BUSY Bar's menu, to BUSY's rules: a clipboard with a tick, the routine ticked off step by
# step. Front, 8x8: four materials (wood, metal, paper, the green tick), each in three tones lit from the top right.
# Back, 11x11: the same clipboard in one grey, #888888, the tick drawn as lines.
APP_COLORS = {
    "H": "#F0B070", "B": "#B86C30", "D": "#5C3014",  # wood: highlight, base, shadow
    "M": "#E8F0F8", "m": "#98A8B8", "n": "#4C5C6C",  # metal clip
    "P": "#FFFFFF", "p": "#E4E8EE", "q": "#8C94A4",  # paper
    "G": "#60E878", "g": "#20A040", "h": "#0C5020",  # the tick
    "#": "#888888",
}
FRONT_ICON = [
    "...mM...",
    "BHnmmMHH",
    "DpppppGH",
    "DppppgGH",
    "DgppggpH",
    "DhgggppB",
    "DqhhqqqB",
    "DDDDBBBB",
]
BACK_ICON = [
    "...#####...",
    "##.#####.##",
    "#.........#",
    "#.........#",
    "#......##.#",
    "#.....##..#",
    "#.##.##...#",
    "#..###....#",
    "#.........#",
    "#.........#",
    "###########",
]


def pixel_icon(rows):
    im = Image.new("RGBA", (len(rows[0]), len(rows)), CLEAR)
    for y, row in enumerate(rows):
        for x, letter in enumerate(row):
            if letter != ".":
                h = APP_COLORS[letter].lstrip("#")
                im.putpixel((x, y), (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255))
    return im


def app_icons(preview=None, scale=8):
    """Writes src/appmeta's two icons; with `preview`, first an 8x sheet of the old and new ones on black."""
    folder = APP / "src/appmeta"
    new = {"icon_front_8x8.png": pixel_icon(FRONT_ICON), "icon_back_11x11.png": pixel_icon(BACK_ICON)}
    if preview is not None:
        old = {name: Image.open(folder / name).convert("RGBA") for name in new}
        cell = 13 * scale
        sheet = Image.new("RGBA", (2 * cell + scale, 2 * cell + scale), (0, 0, 0, 255))
        for row, pictures in enumerate((old, new)):
            for col, name in enumerate(new):
                im = pictures[name]
                sheet.alpha_composite(im.resize((im.width * scale, im.height * scale), Image.NEAREST), (col * cell + scale, row * cell + scale))
        Path(preview).parent.mkdir(parents=True, exist_ok=True)
        sheet.save(preview)
        print(f"  preview (old above, new below): {preview}")
    for name, im in new.items():
        # The back display is grey: its icon is saved as grey with alpha, as the BUSY Bar and the catalog take it.
        (im.convert("LA") if name.startswith("icon_back") else im).save(folder / name)
        print(f"  src/appmeta/{name}")


def main():
    args = sys.argv[1:]
    preview = Path(args[args.index("--icon-preview") + 1]) if "--icon-preview" in args else None
    if "--app-icons" in args:
        app_icons(preview)
        return
    sheets = Path(args[args.index("--sheets") + 1]) if "--sheets" in args else None
    app_icons(preview)
    convert = encoder()
    drawn = {}
    for name, draw in ICONS.items():
        frames, sections = draw()
        drawn[name] = frames
        save_anim(convert, name, frames, sections)
        if sheets:
            save_sheet(sheets, name, frames)
    for name, draw in SCENES.items():
        frames, sections = draw()
        save_anim(convert, name, frames, sections)
        if sheets:
            save_sheet(sheets, name, frames, scale=4, step=3)
    if sheets:
        save_overview(sheets, drawn)


if __name__ == "__main__":
    main()
