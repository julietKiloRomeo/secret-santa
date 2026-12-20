from conftest import login

from achievement_catalog import CATALOG, highest_tiers, tier_for


def _insert_score(appmod, game, name, score):
    import sqlite3
    from datetime import datetime, timezone

    con = sqlite3.connect(appmod.DB_PATH)
    con.execute(
        "INSERT INTO scores (game, name, score, created_at) VALUES (?, ?, ?, ?)",
        (game, name, score, datetime.now(timezone.utc).isoformat()),
    )
    con.commit()
    con.close()


def _unlock(appmod, name, achievement_id):
    import sqlite3
    from datetime import datetime, timezone

    con = sqlite3.connect(appmod.DB_PATH)
    con.execute(
        "INSERT OR IGNORE INTO achievements (name, achievement_id, unlocked_at) VALUES (?, ?, ?)",
        (name, achievement_id, datetime.now(timezone.utc).isoformat()),
    )
    con.commit()
    con.close()


# --- catalogue ---------------------------------------------------------------


def test_catalogue_has_snake_loops_pac_santa_flawless_and_flappy_delivery_tiers():
    tracks = {}
    for aid, entry in CATALOG.items():
        tracks.setdefault(aid.rsplit(":", 1)[0], []).append(entry["tier"])
    assert tracks == {
        "snake:loops": [1, 2, 3],
        "pac-santa:flawless": [1, 2, 3],
        "flappy-santa:delivery": [1, 2, 3],
        "reindeer-rush:nightmares": [1, 2, 3],
    }


def test_reindeer_nightmare_tier_names_and_images():
    names = [CATALOG[f"reindeer-rush:nightmares:{n}"]["name"] for n in (1, 2, 3)]
    images = [CATALOG[f"reindeer-rush:nightmares:{n}"]["image"] for n in (1, 2, 3)]
    assert names == ["Mara", "Nótt", "Dagr"]
    assert images == ["badges/mara.png", "badges/nott.png", "badges/dagr.png"]


def test_flappy_delivery_tier_names_and_images():
    names = [CATALOG[f"flappy-santa:delivery:{n}"]["name"] for n in (1, 2, 3)]
    images = [CATALOG[f"flappy-santa:delivery:{n}"]["image"] for n in (1, 2, 3)]
    assert names == ["Ratatosk", "Hermod", "Hugin & Munin"]
    assert images == [
        "badges/ratatosk.png",
        "badges/hermod.png",
        "badges/hugin-munin.png",
    ]


def test_highest_tier_is_kept_per_game_track():
    ids = ["snake:loops:3", "pac-santa:flawless:1", "pac-santa:flawless:2"]
    assert highest_tiers(ids) == ["snake:loops:3", "pac-santa:flawless:2"]


def test_every_entry_has_a_name_snark_and_reward():
    for aid, entry in CATALOG.items():
        assert entry["name"], aid
        assert entry["snark"], aid
        assert entry["reward"], aid


def test_highest_tier_per_track_only():
    ids = ["snake:loops:1", "snake:loops:2", "snake:shield:3", "snake:trim:3"]
    picked = highest_tiers(ids)
    assert picked == ["snake:loops:2"]


def test_unknown_achievement_ids_are_ignored():
    assert highest_tiers(["snake:nope:9", "bogus"]) == []
    assert tier_for("snake:nope:9") is None


# --- api ---------------------------------------------------------------------


def test_players_endpoint_needs_login(client, appmod):
    assert client.get("/api/players").status_code == 401


def test_players_lists_every_player_with_profile_scores_and_badges(client, appmod):
    login(client, "ditte")
    _insert_score(appmod, "snake", "ditte", 12)
    _insert_score(appmod, "snake", "emma", 30)
    _insert_score(appmod, "flappy-santa", "ditte", 7)
    _unlock(appmod, "ditte", "snake:shield:3")
    _unlock(appmod, "ditte", "snake:shield:6")
    _unlock(appmod, "ditte", "snake:trim:10")
    _unlock(appmod, "ditte", "snake:loops:1")
    _unlock(appmod, "ditte", "snake:loops:2")
    r = client.get("/api/players")
    assert r.status_code == 200
    by = {p["name"]: p for p in r.json()["players"]}
    assert "ditte" in by and "emma" in by
    assert by["ditte"]["best_scores"] == {"snake": 12, "flappy-santa": 7}
    assert [b["id"] for b in by["ditte"]["badges"]] == ["snake:loops:2"]
    assert by["ditte"]["badges"][0]["name"] == "Ouroboros"


def test_players_shows_wish_and_avatar_when_set(client, appmod):
    login(client, "ditte")
    client.put("/api/profile/ditte", json={"wish_html": "<b>sokker</b>"})
    by = {p["name"]: p for p in client.get("/api/players").json()["players"]}
    assert by["ditte"]["wish_html"] == "<b>sokker</b>"
    assert by["ditte"]["avatar"] is None
    assert by["emma"]["wish_html"] == ""


def test_players_page_renders_cards(client, appmod):
    login(client, "ditte")
    r = client.get("/spillere")
    assert r.status_code == 200
    assert 'id="player-cards"' in r.text
    assert 'href="/spillere"' in client.get("/profil").text


def test_players_page_needs_login(client, appmod):
    r = client.get("/spillere")
    assert r.status_code == 302 and r.headers["location"] == "/"


def test_players_api_never_returns_unsanitized_wish_html(client, appmod):
    # The card template inserts wish_html as HTML. Only the sanitizer stands between a
    # stored wish and the page, so a script in the store must not reach the API.
    import sqlite3

    login(client, "ditte")
    con = sqlite3.connect(appmod.DB_PATH)
    con.execute(
        "INSERT INTO profiles (name, wish_html, updated_at) VALUES ('emma', '<script>x()</script><b>hi</b>', 'now')"
        " ON CONFLICT(name) DO UPDATE SET wish_html = excluded.wish_html"
    )
    con.commit()
    con.close()
    by = {p["name"]: p for p in client.get("/api/players").json()["players"]}
    assert "<script" not in by["emma"]["wish_html"].lower()
    assert "<b>hi</b>" in by["emma"]["wish_html"]


def test_every_badge_has_a_committed_image():
    from pathlib import Path

    root = Path(__file__).resolve().parent.parent
    for aid, entry in CATALOG.items():
        assert entry.get("image"), aid
        assert (root / "static" / entry["image"]).is_file(), entry["image"]


def test_players_api_returns_badge_image_urls(client, appmod):
    login(client, "ditte")
    _unlock(appmod, "ditte", "snake:loops:3")
    by = {p["name"]: p for p in client.get("/api/players").json()["players"]}
    badge = by["ditte"]["badges"][0]
    assert badge["image"] == "/static/badges/jormungandr.png"


def test_posted_flappy_achievement_shows_on_players(client, appmod):
    login(client, "ditte")
    for n in (1, 2):
        r = client.post(
            "/api/achievements", json={"achievement_id": f"flappy-santa:delivery:{n}"}
        )
        assert r.status_code == 200
    by = {p["name"]: p for p in client.get("/api/players").json()["players"]}
    badges = by["ditte"]["badges"]
    assert [b["id"] for b in badges] == ["flappy-santa:delivery:2"]
    assert badges[0]["name"] == "Hermod"
    assert badges[0]["image"] == "/static/badges/hermod.png"


def test_badge_images_are_clipped_to_a_circle():
    # The PNGs carry an opaque square background, so the card must clip them round.
    from pathlib import Path

    template = Path(__file__).resolve().parent.parent / "templates" / "spillere.html"
    assert "rounded-full object-cover" in template.read_text()


def test_player_cards_show_badges_not_scores():
    from pathlib import Path

    template = Path(__file__).resolve().parent.parent / "templates" / "spillere.html"
    text = template.read_text()
    assert "best_scores" not in text
    assert "Ingen scores" not in text
