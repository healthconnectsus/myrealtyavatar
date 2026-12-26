"""Draws how far away everything in the house photos is, for the front page's camera (src/lib/film.ts).

Coordinates are pixels in the photo at 900 x 600. A flat surface has a distance whose inverse changes evenly across the
photo, so three corners with their inverse distance (1 / metres) are enough to fill it. Run: python scripts/house-depth.py
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "house")
W, H, TOP = 900, 600, 0.4
yy, xx = np.mgrid[0:H, 0:W].astype(float)


def inside(points):
    mask = Image.new("L", (W, H))
    ImageDraw.Draw(mask).polygon([tuple(p[:2]) for p in points], fill=255)
    return np.array(mask) > 0


def put(depth, points, far=None, mask=None):
    """points: (x, y, inverse) corners; or (x, y) corners with one inverse distance in far."""
    area = inside(points)
    if mask is not None:
        area &= mask
    if far is not None:
        depth[area] = far
        return
    p = np.array(points, float)
    a, b, c = np.linalg.lstsq(np.c_[p[:, :2], np.ones(len(p))], p[:, 2], rcond=None)[0]
    depth[area] = (a * xx + b * yy + c)[area]


def box(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def photo(name):
    return np.array(Image.open(os.path.join(HERE, name + ".webp")).convert("RGB").resize((W, H), Image.LANCZOS)).astype(float)


def sky(name, below):
    r, g, b = np.moveaxis(photo(name), 2, 0)
    mask = Image.fromarray((((b > g + 6) & (b > 105) & (yy < below)) * 255).astype("uint8"))
    return np.array(mask.filter(ImageFilter.MedianFilter(5))) > 127


def front():
    d = np.clip((yy - 345) / 1120, 0.045, 0.3)
    put(d, box(55, 60, 900, 440), 0.062)
    d[(yy > 385)] = np.clip((yy - 345) / 1120, 0.062, 0.3)[yy > 385]
    put(d, box(0, 90, 60, 400), 0.05)
    put(d, box(765, 30, 900, 260), 0.045)
    put(d, [(120, 130), (245, 66), (372, 200), (350, 370), (120, 370)], 0.068)
    put(d, [(336, 232), (562, 246), (562, 264), (336, 254)], 0.07)
    put(d, box(362, 264, 474, 384), 0.054)
    put(d, [(616, 262), (875, 290), (875, 405), (640, 405)], 0.07)
    put(d, box(60, 255, 220, 455), 0.08)
    put(d, box(205, 385, 400, 458), 0.083)
    put(d, box(345, 320, 398, 392), 0.075)
    put(d, box(484, 320, 528, 392), 0.075)
    put(d, box(565, 360, 740, 432), 0.078)
    # Slate roofs are as blue as the sky, so only the blue that is connected to the open sky counts.
    open_sky = Image.fromarray((sky("front", 330) * 255).astype("uint8"))
    ImageDraw.floodfill(open_sky, (600, 20), 128)
    leaves = np.array(open_sky) != 128
    put(d, [(0, 0), (385, 0), (385, 40), (230, 70), (110, 110), (70, 215), (0, 225)], 0.12, leaves)
    d[~leaves & (yy < 330)] = 0.016
    return d


def living():
    d = np.clip((yy - 330) / 900, 0.09, 0.32)
    put(d, [(320, 60, 0.094), (320, 425, 0.094), (0, 495, 0.183), (0, 0, 0.183)])
    put(d, [(318, 0, 0.094), (240, 0, 0.12), (320, 60, 0.094)])
    put(d, box(320, 0, 722, 412), 0.094)
    put(d, box(473, 0, 722, 418), 0.1)
    put(d, box(530, 308, 668, 384), 0.088)
    put(d, box(722, 180, 900, 395), 0.06)
    put(d, [(775, 0, 0.1), (900, 0, 0.16), (900, 140, 0.16), (735, 115, 0.095)])
    put(d, [(838, 150, 0.1), (900, 135, 0.15), (900, 410, 0.15), (838, 390, 0.1)])
    put(d, box(285, 110, 490, 420), 0.115)
    put(d, [(45, 432, 0.25), (305, 432, 0.25), (398, 372, 0.13), (180, 352, 0.13)])
    put(d, [(45, 425), (305, 425), (305, 560), (45, 560)], 0.25)
    put(d, [(305, 425, 0.25), (398, 372, 0.13), (398, 440, 0.13), (305, 560, 0.25)])
    put(d, [(435, 470, 0.2), (660, 470, 0.2), (620, 425, 0.14), (460, 425, 0.14)])
    put(d, box(433, 470, 660, 530), 0.21)
    put(d, box(460, 358, 563, 452), 0.17)
    put(d, box(657, 373, 800, 475), 0.16)
    put(d, box(715, 395, 900, 552), 0.24)
    return d


def kitchen():
    d = np.clip((yy - 270) / 900, 0.11, 0.36)
    put(d, [(0, 0, 0.186), (900, 0, 0.186), (775, 118, 0.11), (215, 118, 0.11)])
    put(d, box(200, 105, 775, 360), 0.11)
    put(d, box(405, 107, 562, 255), 0.13)
    put(d, [(0, 40, 0.26), (215, 112, 0.11), (215, 400, 0.11), (0, 520, 0.26)])
    put(d, [(772, 118, 0.12), (900, 30, 0.28), (900, 480, 0.28), (772, 420, 0.12)])
    put(d, [(198, 398, 0.33), (822, 398, 0.33), (735, 355, 0.2), (268, 355, 0.2)])
    put(d, box(198, 395, 822, 578), 0.33)
    put(d, box(270, 395, 772, 592), 0.35)
    put(d, box(318, 228, 495, 376), 0.25)
    for left in (281, 451, 620):
        put(d, box(left, 145, left + 102, 208), 0.25)
        put(d, box(left + 44, 0, left + 58, 150), 0.25)
    return d


def bedroom():
    d = np.clip((yy - 300) / 900, 0.1, 0.33)
    put(d, [(0, 0, 0.13), (433, 50, 0.1), (433, 390, 0.1), (0, 400, 0.13)])
    put(d, [(433, 0, 0.1), (900, 0, 0.2), (900, 440, 0.2), (433, 390, 0.1)])
    put(d, box(335, 60, 433, 330), 0.115)
    put(d, [(520, 210, 0.14), (820, 210, 0.17), (820, 420, 0.17), (520, 330, 0.14)])
    put(d, [(300, 350, 0.17), (560, 312, 0.15), (800, 340, 0.17), (760, 430, 0.22), (560, 545, 0.27), (300, 390, 0.22)])
    put(d, box(250, 385, 520, 565), 0.28)
    put(d, box(800, 195, 900, 485), 0.22)
    put(d, box(405, 215, 512, 312), 0.13)
    put(d, box(0, 308, 125, 458), 0.2)
    put(d, box(115, 345, 175, 440), 0.17)
    return d


def patio():
    d = np.clip((yy - 395) / 975, 0.06, 0.22)
    put(d, box(0, 90, 300, 440), 0.045)
    put(d, [(285, 140, 0.06), (900, 0, 0.1), (900, 300, 0.1), (285, 230, 0.06)])
    put(d, box(210, 265, 775, 430), 0.066)
    put(d, [(165, 232, 0.08), (855, 118, 0.135), (855, 165, 0.135), (775, 215, 0.12), (320, 275, 0.07), (165, 250, 0.08)])
    put(d, box(160, 245, 214, 432), 0.08)
    put(d, box(775, 160, 848, 455), 0.13)
    put(d, box(425, 370, 775, 445), 0.09)
    put(d, box(255, 375, 400, 420), 0.085)
    put(d, box(848, 0, 900, 460), 0.14)
    put(d, box(0, 390, 260, 475), 0.095)
    put(d, [(735, 580), (760, 440), (850, 345), (900, 340), (900, 600), (735, 600)], 0.19)
    leaves = ~sky("patio", 300)
    put(d, [(0, 0), (450, 0), (440, 60), (360, 125), (120, 110), (60, 160), (0, 160)], 0.17, leaves)
    d[~leaves & (yy < 260) & (xx < 620)] = 0.016
    return d


for name, make in dict(front=front, living=living, kitchen=kitchen, bedroom=bedroom, patio=patio).items():
    image = Image.fromarray((np.clip(make() / TOP, 0, 1) * 255).astype("uint8"))
    image.filter(ImageFilter.GaussianBlur(2.2)).resize((450, 300), Image.LANCZOS).save(os.path.join(HERE, f"depth-{name}.png"), optimize=True)
