"""Pac-Santa art: every drawn sprite exists, is square, and has a transparent background; the view uses them."""

import json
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
    "pu-freeze",
    "pu-ghost",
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


# Old fixed ghost art is no longer drawn; the view loads the chaser and personality sprites instead.
RETIRED_GHOSTS = {"ghost-grinch", "ghost-krampus", "ghost-snowman", "ghost-frost"}


def test_view_draws_pac_sprites():
    src = VIEW.read_text(encoding="utf-8")
    assert "/static/sprites/pac/${key}.png" in src
    for key in NAMES:
        if key in RETIRED_GHOSTS:
            continue
        assert f"'{key}'" in src, f"view does not load pac/{key}.png"


def test_santa_profile_facing_is_recorded_and_checked_by_hand():
    # Profile Santa is checked by eye (screenshot), not by pixel heuristics. The metadata records
    # the result so the view knows the sprite faces right and the rotation (FACING) applies.
    facing = json.loads((SPRITES / "facing.json").read_text(encoding="utf-8"))
    for name in ("santa-open", "santa-closed"):
        assert facing[name] == "right", f"{name} must be recorded as facing right"


def test_all_ghosts_have_all_four_facings():
    # Each new personality has an up/down/left/right sprite; the view picks one by movement direction.
    for personality in ("chaser", "sprinter", "shy", "ambusher"):
        for d in ("up", "down", "left", "right"):
            name = f"ghost-{personality}-{d}"
            with Image.open(SPRITES / f"{name}.png") as im:
                assert im.size == (96, 96) and im.mode == "RGBA", name
                assert im.getpixel((0, 0))[3] == 0, f"{name} background is not transparent"


def test_view_loads_new_santa_and_ghost_direction_sprites():
    # The view must load every texture the helper can ask for, or a moving ghost renders blank.
    src = VIEW.read_text(encoding="utf-8")
    for personality in ("chaser", "sprinter", "shy", "ambusher"):
        for d in ("up", "down", "left", "right"):
            assert f"'ghost-{personality}-{d}'" in src, f"view does not load ghost-{personality}-{d}"


def test_view_uses_personality_helpers_and_overlays():
    src = VIEW.read_text(encoding="utf-8")
    assert "from './pac_sprites.js'" in src
    for helper in ("ghostKeyFor", "showShyAlert", "showSprintStreaks", "introCardFor"):
        assert helper in src, f"view does not use {helper}"
    assert "g.joined" in src, "view does not show the intro for joined personalities"
