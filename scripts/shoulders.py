"""The advisors' portraits end at the shoulders' cut. This draws the rest of both shoulders and upper arms in the jacket's own cloth.
usage: python scripts/shoulders.py  ->  public/avatar/NAME-body.webp: 1080x960, the 720 px portrait in the middle, only the jacket (the living face goes in front)"""
import cv2, numpy as np
from PIL import Image

W, H, PW, X = 1080, 960, 720, 180
IN = 8  # px inside the cut where the portrait's own cloth takes over
rng = np.random.default_rng(4)
grain = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 0.8)
grain = grain / grain.std() * 1.6

for name in ("nina", "mateo", "amara", "aiko"):
    a = np.array(Image.open(f"public/avatar/{name}.webp").convert("RGBA")).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3] / 255
    out = np.zeros((H, W, 3), np.float32); cover = np.zeros((H, W), np.float32)
    out[:, X:X + PW] = rgb; cover[:, X:X + PW] = al
    for side in (-1, 1):
        flip = (lambda m: m) if side > 0 else (lambda m: m[:, ::-1])
        p, q = flip(rgb), flip(al)                       # both sides are drawn as the right one
        def top(c):                                      # the shoulder's edge, from below, so that loose hair does not count
            empty = np.where(q[:, c] < 0.5)[0]
            return int(empty[-1]) + 1 if len(empty) else 0
        if top(PW - 1) >= H: continue                    # this arm already ends inside the portrait
        c0 = PW - IN
        y0 = top(c0); slope = np.clip((top(c0) - top(c0 - 60)) / 60, 0.12, 0.6)
        # the outline: on along the shoulder's own slope, round, then down the arm
        reach, drop = (58 if name == "amara" else 104), 92   # her other arm shows how wide she is
        P = np.array([[c0, y0], [c0 + reach * 0.62, y0 + reach * 0.62 * slope], [c0 + reach * 0.98, y0 + drop * 0.55 + 14], [c0 + reach + 12, H + 40]], np.float32)
        t = np.linspace(0, 1, 200)[:, None]
        curve = (1 - t) ** 3 * P[0] + 3 * (1 - t) ** 2 * t * P[1] + 3 * (1 - t) * t ** 2 * P[2] + t ** 3 * P[3]
        S = 4; big = np.zeros((H * S, 520 * S), np.uint8); ox = PW - 260
        poly = np.vstack([curve, [[c0, H + 40]]]) - [ox, 0]
        cv2.fillPoly(big, [np.round(poly * S).astype(np.int32)], 255, cv2.LINE_AA)
        shape = cv2.resize(big, (520, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        # the cloth: the light at the cut goes on (by distance below the shoulder line), darker as the arm turns away
        near = p[:, c0 - 20:c0 + 1]; qn = q[:, c0 - 20:c0 + 1, None]
        col = (near * qn).sum(1) / np.maximum(qn.sum(1), 1e-3)
        col[:y0 + 7] = col[y0 + 7]; col = cv2.GaussianBlur(col[:, None], (1, 31), 9)[:, 0]
        xs = np.arange(520) + ox
        line = np.interp(xs, curve[:, 0], curve[:, 1])
        yy = np.arange(H)[:, None]; depth = np.clip(yy - line[None], 0, H)
        src = np.clip(y0 + depth, 0, H - 1).astype(int); cloth = col[src]
        far = cv2.distanceTransform((big > 127).astype(np.uint8), cv2.DIST_L2, 5)[::S, ::S] / S
        turn = 0.74 + 0.26 * np.clip(far / 40, 0, 1) ** 0.6
        seam_x = c0 + reach * 0.42 + np.clip(depth, 0, 400) * 0.10     # where the sleeve is set in: a soft crease
        d = xs[None] - seam_x; fade = np.clip(depth / 10, 0, 1) * np.clip(1.25 - depth / 190, 0.25, 1)
        crease = 1 - 0.26 * np.exp(-(d / 2.0) ** 2) * fade - 0.10 * np.exp(-((d + 7) / 9) ** 2) * fade + 0.09 * np.exp(-((d - 8) / 7) ** 2) * fade
        g = (flip(grain))[:, :520]
        ease = np.clip((xs - c0) / 34, 0, 1)[None]          # no step where the drawn cloth begins
        cloth = cloth * (1 - ease + ease * turn * crease)[..., None] + g[..., None]
        w = (xs >= c0)[None] * np.ones((H, 1))
        wide = np.zeros((H, W, 3), np.float32); wa = np.zeros((H, W), np.float32)
        x1 = X + ox; n = min(520, W - x1); wide[:, x1:x1 + n] = cloth[:, :n]; wa[:, x1:x1 + n] = (shape * w)[:, :n]
        blend = np.zeros((H, W), np.float32); blend[:, X + c0:] = 1; blend[:, X + c0 - 22:X + c0] = np.linspace(0, 1, 22)
        # over the blend strip the drawn cloth needs a shape as well: the portrait's own
        strip = slice(X + c0 - 22, X + c0); wa[:, strip] = q[:, c0 - 22:c0]; wide[:, strip] = np.repeat(col[:, None], 22, 1)
        O, C = flip(out), flip(cover)
        oo = O * (1 - blend[..., None]) + wide * blend[..., None]; cc = C * (1 - blend) + wa * blend
        O[:] = oo; C[:] = cc
    # only the jacket: nothing above the shoulders, and no hair of the still picture beside the moving hair
    ys = np.arange(H); rim = 74 if name == "nina" else 92   # as wide as the living picture fades (base.css), and her hair hangs lower
    keep = np.ones((H, W), np.float32); keep[:, X + rim:X + PW - rim] = np.clip((ys - 900) / 30, 0, 1)[:, None]
    first = min(int(np.where(al[:, c] < 0.5)[0][-1]) + 1 for c in (0, PW - 1))
    keep *= np.clip((ys - (first - 70)) / 20, 0, 1)[:, None]
    A = (cover * keep).clip(0, 1)
    im = np.dstack([out.clip(0, 255), A * 255]).round().astype(np.uint8)
    Image.fromarray(im).save(f"public/avatar/{name}-body.webp", quality=88, method=6)
