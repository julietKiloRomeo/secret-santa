"""Reindeer Rush art: the Rudolph frames are wired in and every drawn sprite exists at the expected size."""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SPRITES = ROOT / "static" / "sprites"
VIEW = ROOT / "static" / "reindeer_rush.js"
FRAMES = ROOT / "static" / "reindeer_frames.js"

# run-6 is a byte copy of run-3 and is not used.
RUDOLPH_RUN = [f"rudolph/run-{i}.png" for i in range(1, 6)]
RUDOLPH_OTHER = [f"rudolph/jump-{i}.png" for i in range(1, 4)] + ["rudolph/slide.png"]


def test_rudolph_frames_exist_and_share_a_size():
    sizes = set()
    for name in RUDOLPH_RUN + RUDOLPH_OTHER:
        path = SPRITES / name
        assert path.exists(), f"missing {name}"
        with Image.open(path) as im:
            sizes.add(im.size)
    assert len(sizes) == 1, f"Rudolph frames differ in size: {sizes}"


def test_view_uses_rudolph_frames_for_run_jump_and_slide():
    assert "RUDOLPH_FRAMES" in VIEW.read_text(encoding="utf-8")
    src = FRAMES.read_text(encoding="utf-8")
    for name in RUDOLPH_RUN + RUDOLPH_OTHER:
        assert name in src, f"{name} not wired in"
    assert "rudolph/run-6.png" not in src


def test_view_no_longer_uses_the_cartoon_reindeer():
    src = VIEW.read_text(encoding="utf-8")
    assert "'rr/run.png'" not in src
    assert "'rr/jump.png'" not in src
    assert "'rr/slide.png'" not in src


RR2 = {
    "bg-sky.png": (1024, 762),
    "bg-far.png": (1024, 762),
    "bg-near.png": (1024, 762),
    "ground-tile.png": (256, 96),
    "ground-left.png": (87, 96),
    "ground-right.png": (87, 96),
    "snowman.png": (86, 128),
    "icicles.png": (84, 128),
    "present-red.png": None,
    "present-green.png": None,
    "present-gold.png": None,
    "fx-snowpuff.png": (34, 32),
    "fx-sparkle.png": (32, 32),
}


def test_rr2_art_exists_and_is_wired_in():
    src = VIEW.read_text(encoding="utf-8")
    for name, size in RR2.items():
        path = SPRITES / "rr2" / name
        assert path.exists(), f"missing rr2/{name}"
        if size:
            with Image.open(path) as im:
                assert im.size == size, f"rr2/{name} is {im.size}, expected {size}"
        assert f"rr2/{name}" in src, f"rr2/{name} not loaded by the view"
    assert (SPRITES / "rr2" / "PROVENANCE.md").exists()


def test_old_rr_art_is_gone():
    assert "/rr/" not in VIEW.read_text(encoding="utf-8")
    assert "'rr/" not in VIEW.read_text(encoding="utf-8")
    assert not (SPRITES / "rr").exists(), "static/sprites/rr/ is unused and should be deleted"
