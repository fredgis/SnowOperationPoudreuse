"""Builds the README banner, docs/banner.jpg, from the cover artwork in deck/booth/cover.jpg.

The banner is the top of the cover: logos, title, slogan, the skier, the Fabric task flow and the lodge. The act cards and
the footer strip are left out. The margins above and below reuse the empty paper between the task flow and the act cards,
copied at the right offset so the paper's dot grid (18 px pitch, dot rows on 11, 29, ... 641) carries on without a seam.
Usage: python build_banner.py
"""
import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "booth", "cover.jpg")
OUT = os.path.join(HERE, "..", "docs", "banner.jpg")
CUT = 652                  # rows 633 to 651 are empty paper: the task flow ends on 632, the act cards start on 652
TOP = slice(634, 648)      # 14 rows above row 0: 648 is a multiple of 18, so dot row 641 lands one pitch above row 11
BOTTOM = slice(634, 652)   # 18 rows, one full pitch, so the grid carries on below the cut


def main():
    cover = np.asarray(Image.open(SRC).convert("RGB"))
    band = cover[634:CUT]
    ref = np.median(band.reshape(-1, 3), axis=0)
    if (np.abs(band.astype(int) - ref).max(axis=2) > 20).sum() > 50:
        raise SystemExit("rows 634 to CUT are not empty paper: check CUT, TOP and BOTTOM against this artwork")
    banner = np.concatenate([cover[TOP], cover[:CUT], cover[BOTTOM]])
    Image.fromarray(banner).save(OUT, "JPEG", quality=92, subsampling=0, optimize=True)
    print("written:", os.path.normpath(OUT), f"{banner.shape[1]} x {banner.shape[0]}")


if __name__ == "__main__":
    main()
