"""Pac-Santa art: every drawn sprite exists, is square, and has a transparent background; the view uses them."""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SPRITES = ROOT / "static" / "sprites" / "pac"
VIEW = ROOT / "static" / "pac_santa.js"
NAMES = [
    "santa-open",
    "santa-closed",
    "ghost-grinch",
    "ghost-krampus",
    "ghost-snowman",
    "ghost-frost",
    "ghost-scared",
    "ghost-eyes",
    "ghost-frozen",
    "pu-shield",
    "pu-speed",
    "pu-freeze",
    "candy-cane",
    "cookie",
]
SIZE = {"candy-cane": 48, "cookie": 48}  # the older pickups; the rest are 96 for high-DPI screens


def test_pac_sprites_exist_square_and_transparent():
    for name in NAMES:
        path = SPRITES / f"{name}.png"
        assert path.exists(), f"missing {name}"
        with Image.open(path) as im:
            side = SIZE.get(name, 96)
            assert im.size == (side, side), f"{name} is {im.size}, expected {side}x{side}"
            assert im.mode == "RGBA", f"{name} has no alpha channel"
            assert im.getpixel((0, 0))[3] == 0, f"{name} background is not transparent"


def test_view_draws_pac_sprites():
    src = VIEW.read_text(encoding="utf-8")
    assert "/static/sprites/pac/${key}.png" in src
    for key in NAMES:
        assert f"'{key}'" in src, f"view does not load pac/{key}.png"
