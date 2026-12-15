"""Category photos cropped to the palette cards' two sizes with ImageMagick."""

import json
import subprocess
from pathlib import Path

# suffix -> (width, height); portrait 2:3, small for the grid, large for the overlay
SIZES = {"-small": (240, 360), "": (800, 1200)}
# a touch darker and less saturated, so the swatch on top stays the strongest colour
MODULATE = "92,85"
QUALITY = "82"


def write_photos(mapping_json, src_dir, out_dir) -> dict:
    """Crop every mapped photo that exists; return slug -> credit for the ones written."""
    out = Path(out_dir)
    out.mkdir(parents=True, exist_ok=True)
    credits = {}
    for slug, entry in json.loads(Path(mapping_json).read_text()).items():
        src = Path(src_dir) / entry["file"]
        if not src.exists():
            continue
        for suffix, (w, h) in SIZES.items():
            subprocess.run(
                ["magick", str(src), "-resize", f"{w}x{h}^", "-gravity", "center", "-extent", f"{w}x{h}",
                 "-modulate", MODULATE, "-strip", "-quality", QUALITY, str(out / f"{slug}{suffix}.webp")],
                check=True,
            )
        credits[slug] = {"credit": entry["credit"], "url": entry["url"]}
    return credits
