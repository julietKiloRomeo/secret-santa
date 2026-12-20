"""Secret Santa + advent mini-games. Run as a single process (state lives in module globals)."""

import json
import os
import re
import sqlite3
import time
from contextlib import closing
from datetime import datetime, timezone

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel, Field
from starlette.middleware.sessions import SessionMiddleware
from werkzeug.security import check_password_hash, generate_password_hash

from achievement_catalog import CATALOG, highest_tiers
from avatar_presets import PRESETS, preset_url
from avatars import AvatarError, avatar_dir, save_avatar
from profile_sanitize import sanitize_wish
from secret_santa import SecretSanta
from storage import (
    archive_scores_path,
    create_snapshot,
    ensure_data_dir,
    env_file_path,
    get_data_dir,
    list_snapshots,
    restore_snapshot,
    scores_db_path,
)

ADMINS = {"jimmy", "ditte"}
# Playwright's throwaway server (e2e/serve.sh) opens unpublished games as admin.
# Render sets RENDER on every service, so this can never apply in production.
if os.environ.get("E2E_ADMIN") == "1" and not os.environ.get("RENDER"):
    ADMINS = ADMINS | {"playwright"}
ORDINALS = ["Første", "Anden", "Tredje", "Fjerde", "Femte", "Sjette", "Syvende", "Ottende", "Niende", "Tiende"]
# Advent order. The slug is the permanent game id (URL, scores, achievements);
# the "N. Advent" title comes from the position, so reordering is a one-line move.
ADVENT_ORDER = [
    ("snake", "Snake", "forste_advent.html"),
    ("pac-santa", "Pac-Santa", "femte_advent.html"),
    ("flappy-santa", "Flappy Santa", "anden_advent.html"),
    ("reindeer-rush", "Reindeer Rush", "fjerde_advent.html"),
    ("jingle-bell-hero", "Jingle Bell Hero", "tredje_advent.html"),
    ("nissen-og-kuglen", "Nissen & Kuglen", "bauble.html"),
    ("snoekugle-kast", "Snøkugle-kast", "under_construction.html"),
    ("pakkepuslespil", "Pakkepuslespil", "under_construction.html"),
    ("julebag", "Julebag", "under_construction.html"),
    ("nisse-hop", "Nisse-hop", "under_construction.html"),
]
# slug -> (title, game name, template)
GAMES = {
    slug: (f"{ORDINALS[i]} Advent", name, template)
    for i, (slug, name, template) in enumerate(ADVENT_ORDER)
}
# Earlier ids (route names, then advent-N) -> slug. Rows are renamed at boot; URLs redirect.
OLD_GAME_IDS = {
    "forste-advent": "snake",
    "anden-advent": "flappy-santa",
    "tredje-advent": "jingle-bell-hero",
    "fjerde-advent": "reindeer-rush",
    "advent-1": "snake",
    "advent-2": "flappy-santa",
    "advent-3": "jingle-bell-hero",
    "advent-4": "reindeer-rush",
    "advent-5": "pac-santa",
    "advent-6": "nissen-og-kuglen",
    "advent-7": "snoekugle-kast",
    "advent-8": "pakkepuslespil",
    "advent-9": "julebag",
    "advent-10": "nisse-hop",
}
MAX_NAME = 18

ENV_FILE = env_file_path()
load_dotenv(ENV_FILE, override=True)
SECRET_KEY = os.environ[
    "SECRET_KEY"
]  # no fallback: a default key makes sessions forgeable
ensure_data_dir()
DB_PATH = scores_db_path()


def load_logins():
    # Strip quotes and whitespace that paste into Render's env UI or .env files.
    return {
        k[len("LOGIN_") :].lower(): v.strip().strip("'\"").strip()
        for k, v in os.environ.items()
        if k.startswith("LOGIN_")
    }


def load_draw():
    santa = SecretSanta(data_dir=get_data_dir())
    try:
        santa.load()
    except FileNotFoundError:
        santa.draw()
        santa.save()
    return santa


def db():
    return closing(sqlite3.connect(DB_PATH))


def init_db():
    with db() as con, con:
        con.execute(
            "CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY AUTOINCREMENT,"
            " game TEXT NOT NULL, name TEXT NOT NULL, score INTEGER NOT NULL, created_at TEXT NOT NULL)"
        )
        con.execute(
            "CREATE INDEX IF NOT EXISTS idx_scores_game_score ON scores(game, score DESC)"
        )
        con.execute(
            "CREATE TABLE IF NOT EXISTS games (game TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0)"
        )
        con.execute(
            "CREATE TABLE IF NOT EXISTS logins (name TEXT PRIMARY KEY, hash TEXT NOT NULL)"
        )
        con.execute(
            "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)"
        )
        con.execute(
            "CREATE TABLE IF NOT EXISTS profiles (name TEXT PRIMARY KEY, wish_html TEXT NOT NULL DEFAULT '',"
            " avatar TEXT, updated_at TEXT)"
        )
        con.execute(
            "CREATE TABLE IF NOT EXISTS achievements (name TEXT NOT NULL, achievement_id TEXT NOT NULL,"
            " unlocked_at TEXT NOT NULL, PRIMARY KEY (name, achievement_id))"
        )
        # Seed once from LOGIN_* env vars (first deploy only). After that the DB is the source.
        if con.execute("SELECT COUNT(*) FROM logins").fetchone()[0] == 0:
            con.executemany(
                "INSERT INTO logins (name, hash) VALUES (?, ?)",
                list(load_logins().items()),
            )
        con.executemany(
            # New games start inactive; an admin publishes them at /admin.
            "INSERT OR IGNORE INTO games (game, enabled) VALUES (?, 0)",
            [(g,) for g in GAMES],
        )
        # Rename legacy rows once: copy old ids to new ones, then drop the old rows.
        for old, new in OLD_GAME_IDS.items():
            con.execute(
                "UPDATE OR IGNORE scores SET game = ? WHERE game = ?", (new, old)
            )
            con.execute("DELETE FROM scores WHERE game = ?", (old,))
            con.execute(
                "INSERT INTO games (game, enabled) SELECT ?, enabled FROM games WHERE game = ?"
                " ON CONFLICT(game) DO UPDATE SET enabled = excluded.enabled",
                (new, old),
            )
            con.execute("DELETE FROM games WHERE game = ?", (old,))
            # Achievement ids start with the game id: "advent-1:loops:2" -> "snake:loops:2".
            con.execute(
                "UPDATE OR IGNORE achievements SET achievement_id = ? || substr(achievement_id, ?)"
                " WHERE achievement_id LIKE ?",
                (new, len(old) + 1, old + ":%"),
            )
            con.execute("DELETE FROM achievements WHERE achievement_id LIKE ?", (old + ":%",))
        # Once: the admin toggle became the only publish gate. Older DBs seeded every game
        # enabled, so switch off all but the games that were live (snake) or switched on (pac-santa).
        if con.execute("SELECT 1 FROM settings WHERE key = 'publish_gate'").fetchone() is None:
            con.execute("UPDATE games SET enabled = 0 WHERE game NOT IN ('snake', 'pac-santa')")
            con.execute("INSERT INTO settings (key, value) VALUES ('publish_gate', '1')")


SS = load_draw()
init_db()

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(SessionMiddleware, secret_key=SECRET_KEY, same_site="lax")
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")


@app.exception_handler(HTTPException)
def http_error(request: Request, exc: HTTPException):
    return JSONResponse(
        {"success": False, "error": exc.detail}, status_code=exc.status_code
    )


# --- helpers ---------------------------------------------------------------


# Shown instead of a real recipient until DRAW_LIVE is set. Testing only; not a security control.
DUMMY_RECIPIENT = "Buddy the Elf"


def draw_live():
    with db() as con:
        row = con.execute(
            "SELECT value FROM settings WHERE key = 'draw_live'"
        ).fetchone()
    if row is not None:
        return row[0] == "1"
    return os.environ.get("DRAW_LIVE", "").lower() in ("1", "true", "yes", "on")


def recipient_for(name):
    if not draw_live():
        return DUMMY_RECIPIENT
    return (SS.config.get(name) or "").capitalize()


def is_game_enabled(game):
    with db() as con:
        row = con.execute(
            "SELECT enabled FROM games WHERE game = ?", (game,)
        ).fetchone()
    return row is not None and bool(row[0])


def active_games():
    """Enabled game ids, in advent order."""
    with db() as con:
        on = {g for (g,) in con.execute("SELECT game FROM games WHERE enabled = 1")}
    return [g for g in GAMES if g in on]


def known_game(game: str):
    if game not in GAMES:
        raise HTTPException(404, "Unknown game")
    return game


def require_user(request: Request):
    user = request.session.get("user")
    if not user:
        raise HTTPException(401, "Unauthorized")
    return user


def require_admin(user=Depends(require_user)):
    if user not in ADMINS:
        raise HTTPException(403, "Forbidden")
    return user


# Changes on every server start, so browsers fetch fresh CSS and game scripts after a deploy.
ASSET_VERSION = str(int(time.time()))


def render(request: Request, template: str, **ctx):
    user = request.session.get("user")
    admin = user in ADMINS
    return templates.TemplateResponse(
        request,
        template,
        {
            "session": request.session,
            "asset_version": ASSET_VERSION,
            "is_admin_user": lambda: admin,
            **ctx,
        },
    )


def to_login():
    return RedirectResponse("/", status_code=302)


# --- pages -----------------------------------------------------------------


@app.get("/")
def index(request: Request):
    return render(request, "index.html")


@app.get("/healthz")
def healthz():
    return {"status": "ok"}


@app.get("/lodtraekning")
def lodtraekning(request: Request):
    user = request.session.get("user")
    if not user:
        return to_login()
    return render(
        request,
        "lodtraekning.html",
        name=user,
        recipient=recipient_for(user),
    )


# Full-screen shell settings per game: stage/canvas ids, HUD title, hint line and Phaser script.
GAME_SHELL = {
    "snake": {
        "stage_id": "snake-stage",
        "canvas_wrap_id": "snake-wrap",
        "game_title": "Jule Snake",
        "game_hint": "Stryg eller brug piletasterne for at styre",
        "game_script": "forste_advent.js",
    },
    "flappy-santa": {
        "stage_id": "santa-stage",
        "canvas_wrap_id": "santa-canvas-wrap",
        "game_title": "Flappy Santa",
        "game_hint": "Tryk eller mellemrum for at flyve",
        "game_script": "anden_advent.js",
    },
    "jingle-bell-hero": {
        "stage_id": "bell-stage",
        "canvas_wrap_id": "jingle-bell-hero-root",
        "game_title": "Jingle Bell Hero",
        "game_hint": "D F J K eller tryk på linjerne",
        "game_script": "jingle_bell_hero.js",
    },
    "reindeer-rush": {
        "stage_id": "reindeer-stage",
        "canvas_wrap_id": "reindeer-canvas",
        "game_title": "Reindeer Rush",
        "game_hint": "Tryk for at hoppe · hold for højere hop · swipe ned for at dukke · swipe højre for at dashe",
        "game_script": "reindeer_rush.js",
    },
    "nissen-og-kuglen": {
        "stage_id": "bauble-stage",
        "canvas_wrap_id": "bauble-wrap",
        "game_title": "Nissen & Kuglen",
        "game_hint": "Træk, fjern eller drej klodserne, så kuglen falder i stjernen",
        "game_script": "bauble.js",
    },
    "pac-santa": {
        "stage_id": "pac-stage",
        "canvas_wrap_id": "pac-santa-canvas-wrap",
        "game_title": "Pac-Santa",
        "game_hint": "Swipe eller piletaster for at styre",
        "game_script": "pac_santa.js",
    },
}

# One-line promise shown on the games hub, per game.
GAME_BLURBS = {
    "snake": "Styr nissen gennem snefyldte ruter og saml gaverne.",
    "flappy-santa": "Flyv gennem skorstenene med sleden. Ét tryk, ét hop.",
    "jingle-bell-hero": "Ram tonerne i takt med klokkeklangen.",
    "reindeer-rush": "Løb, hop og dash med Rudolf over sne og snemænd.",
    "pac-santa": "Labyrint med småkager, slik og en sur julemand.",
    "nissen-og-kuglen": "Få kuglen ned i stjernen med så få træk som muligt.",
    "snoekugle-kast": "Kast snebolde mod de bevægelige mål.",
    "pakkepuslespil": "Skub og drej indpakningerne, så gaverne passer.",
    "julebag": "Hæng pynten på træet, før tiden løber ud.",
    "nisse-hop": "Hop op gennem nisselandet fra platform til platform.",
}


@app.get("/spil")
def spil(request: Request):
    if not request.session.get("user"):
        return to_login()
    admin = request.session.get("user") in ADMINS
    active = active_games()
    cards = [
        {
            "id": g,
            "title": GAMES[g][0],
            "name": GAMES[g][1],
            "blurb": GAME_BLURBS[g],
            "published": g in active,
        }
        for g in GAMES
        if admin or g in active
    ]
    return render(request, "spil.html", cards=cards)


@app.get("/spillere")
def players_page(request: Request):
    user = request.session.get("user")
    if not user:
        return to_login()
    return render(request, "spillere.html", player=user)


@app.get("/profil")
def profile_page(request: Request):
    user = request.session.get("user")
    if not user:
        return to_login()
    return render(request, "profil.html", player=user)


@app.get("/high-scores")
def high_scores(request: Request):
    if not request.session.get("user"):
        return to_login()
    games = [(g, f"{GAMES[g][0]} — {GAMES[g][1]}") for g in active_games()]
    return render(request, "high_scores.html", games=games)


@app.get("/admin")
def admin_page(request: Request, user=Depends(require_admin)):
    return render(
        request,
        "admin.html",
        year=SS.year,
        users=sorted(SS.config),
    )


@app.get("/{game}")
def game_page(request: Request, game: str):
    if game in OLD_GAME_IDS:
        return RedirectResponse(f"/{OLD_GAME_IDS[game]}", status_code=301)
    known_game(game)
    user = request.session.get("user")
    if not user:
        return to_login()
    title, _, template = GAMES[game]
    if user not in ADMINS and not is_game_enabled(game):
        return render(request, "under_construction.html", title=title)
    shell = GAME_SHELL.get(game, {})
    return render(request, template, title=title, game=game, default_name=user, **shell)


# --- api -------------------------------------------------------------------


class LoginIn(BaseModel):
    name: str = ""
    code: str = ""


def _check(stored, code):
    # A malformed stored hash is a config error; treat it as a failed login, not a 500.
    try:
        return check_password_hash(stored, code)
    except ValueError:
        return False


@app.post("/api/login")
def login(body: LoginIn, request: Request):
    name = body.name.strip().lower()
    with db() as con:
        row = con.execute("SELECT hash FROM logins WHERE name = ?", (name,)).fetchone()
    stored = row[0] if row else None
    if not stored or not _check(stored, body.code):
        raise HTTPException(401, "Invalid credentials")
    request.session["user"] = name
    return {
        "success": True,
        "name": name,
        "recipient": recipient_for(name),
    }


@app.get("/api/scores/{game}")
def get_scores(game: str = Depends(known_game)):
    with db() as con:
        rows = con.execute(
            "SELECT name, score, created_at FROM scores WHERE game = ? ORDER BY score DESC, id ASC LIMIT 10",
            (game,),
        ).fetchall()
    return {
        "game": game,
        "scores": [{"name": n, "score": s, "created_at": c} for n, s, c in rows],
    }


class ScoreIn(BaseModel):
    name: str = ""
    score: float = Field(ge=0, le=10_000_000)


@app.post("/api/scores/{game}")
def post_score(
    body: ScoreIn, game: str = Depends(known_game), user=Depends(require_user)
):
    name = (body.name.strip() or user)[:MAX_NAME]
    with db() as con, con:
        con.execute(
            "INSERT INTO scores (game, name, score, created_at) VALUES (?, ?, ?, ?)",
            (game, name, int(body.score), datetime.now(timezone.utc).isoformat()),
        )
    return {"success": True}


WISH_MAX = 4000  # characters of wish HTML, after sanitizing


class WishIn(BaseModel):
    wish_html: str = Field(max_length=WISH_MAX * 4)


def _profile_row(name):
    with db() as con:
        return con.execute(
            "SELECT wish_html, avatar FROM profiles WHERE name = ?", (name,)
        ).fetchone()


def _known_player(name):
    with db() as con:
        return (
            con.execute("SELECT 1 FROM logins WHERE name = ?", (name,)).fetchone()
            is not None
        )


@app.get("/api/profile/{name}")
def get_profile(name: str, _=Depends(require_user)):
    if not _known_player(name):
        raise HTTPException(404, "Unknown player")
    row = _profile_row(name)
    # Re-clean on read: the editor loads this as HTML.
    return {
        "name": name,
        "wish_html": sanitize_wish(row[0]) if row else "",
        "avatar": row[1] if row else None,
    }


@app.put("/api/profile/{name}")
def put_profile(name: str, body: WishIn, user=Depends(require_user)):
    if user != name and user not in ADMINS:
        raise HTTPException(403, "Only the owner or an admin can edit this profile")
    if not _known_player(name):
        raise HTTPException(404, "Unknown player")
    wish = sanitize_wish(body.wish_html)
    if len(wish) > WISH_MAX:
        raise HTTPException(422, "Wish list is too long")
    with db() as con, con:
        con.execute(
            "INSERT INTO profiles (name, wish_html, updated_at) VALUES (?, ?, ?)"
            " ON CONFLICT(name) DO UPDATE SET wish_html = excluded.wish_html, updated_at = excluded.updated_at",
            (name, wish, datetime.now(timezone.utc).isoformat()),
        )
    return {"success": True}


AVATAR_MAX_BYTES = 2 * 1024 * 1024


@app.post("/api/profile/{name}/avatar")
async def post_avatar(
    name: str, request: Request, file: UploadFile, user=Depends(require_user)
):
    if user != name and user not in ADMINS:
        raise HTTPException(403, "Only the owner or an admin can change this picture")
    if not _known_player(name):
        raise HTTPException(404, "Unknown player")
    data = await file.read(AVATAR_MAX_BYTES + 1)
    if len(data) > AVATAR_MAX_BYTES:
        raise HTTPException(413, "Picture is larger than 2 MB")
    try:
        filename = save_avatar(name, data, avatar_dir())
    except AvatarError as exc:
        raise HTTPException(400, str(exc))
    url = f"/avatars/{filename}?v={time.time_ns()}"  # changes every upload, so browsers refetch
    with db() as con, con:
        con.execute(
            "INSERT INTO profiles (name, avatar, updated_at) VALUES (?, ?, ?)"
            " ON CONFLICT(name) DO UPDATE SET avatar = excluded.avatar, updated_at = excluded.updated_at",
            (name, url, datetime.now(timezone.utc).isoformat()),
        )
    return {"success": True, "avatar": url}


class PresetIn(BaseModel):
    preset: str = Field(max_length=40)


@app.get("/api/avatar-presets")
def list_presets(_=Depends(require_user)):
    return {
        "presets": [
            {"key": k, "name": v, "url": preset_url(k)} for k, v in PRESETS.items()
        ]
    }


@app.post("/api/profile/{name}/preset")
def pick_preset(name: str, body: PresetIn, user=Depends(require_user)):
    if user != name and user not in ADMINS:
        raise HTTPException(403, "Only the owner or an admin can change this picture")
    if not _known_player(name):
        raise HTTPException(404, "Unknown player")
    if body.preset not in PRESETS:
        raise HTTPException(400, "Unknown preset")
    with db() as con, con:
        con.execute(
            "INSERT INTO profiles (name, avatar, updated_at) VALUES (?, ?, ?)"
            " ON CONFLICT(name) DO UPDATE SET avatar = excluded.avatar, updated_at = excluded.updated_at",
            (name, preset_url(body.preset), datetime.now(timezone.utc).isoformat()),
        )
    return {"success": True, "avatar": preset_url(body.preset)}


@app.get("/avatars/{filename}")
def get_avatar(filename: str, _=Depends(require_user)):
    path = avatar_dir() / filename
    if not path.is_file() or path.parent != avatar_dir():
        raise HTTPException(404, "No picture")
    return FileResponse(
        path, media_type="image/jpeg", headers={"Cache-Control": "no-cache"}
    )


@app.get("/api/players")
def list_players(_=Depends(require_user)):
    """Every player with profile, best score per game and the highest badge per track."""
    with db() as con:
        names = [
            r[0]
            for r in con.execute("SELECT name FROM logins ORDER BY name").fetchall()
        ]
        profiles = {
            r[0]: (r[1], r[2])
            for r in con.execute(
                "SELECT name, wish_html, avatar FROM profiles"
            ).fetchall()
        }
        best = {}
        for name, game, score in con.execute(
            "SELECT name, game, MAX(score) FROM scores GROUP BY name, game"
        ).fetchall():
            best.setdefault(name, {})[game] = score
        unlocked = {}
        for name, aid in con.execute(
            "SELECT name, achievement_id FROM achievements"
        ).fetchall():
            unlocked.setdefault(name, []).append(aid)
    players = []
    for name in names:
        wish, avatar = profiles.get(name, ("", None))
        wish = sanitize_wish(wish)  # re-clean on read: the card inserts this as HTML
        badges = []
        for aid in highest_tiers(unlocked.get(name, [])):
            entry = CATALOG[aid]
            badges.append(
                {
                    "id": aid,
                    "name": entry["name"],
                    "snark": entry["snark"],
                    "reward": entry["reward"],
                    "image": f"/static/{entry['image']}",
                }
            )
        players.append(
            {
                "name": name,
                "wish_html": wish,
                "avatar": avatar,
                "best_scores": best.get(name, {}),
                "badges": badges,
            }
        )
    return {"players": players}


# Achievement ids are "<game>:<track>:<tier>", e.g. "snake:gifts:10". Games send the tier they reached.
ACHIEVEMENT_ID = re.compile(r"^[a-z0-9-]+:[a-z0-9-]+:[0-9]+$")


class AchievementIn(BaseModel):
    achievement_id: str = Field(min_length=5, max_length=80)


@app.post("/api/achievements")
def post_achievement(body: AchievementIn, user=Depends(require_user)):
    if not ACHIEVEMENT_ID.match(body.achievement_id):
        raise HTTPException(400, "Bad achievement id")
    game = body.achievement_id.split(":", 1)[0]
    if game not in GAMES:
        raise HTTPException(400, "Unknown game")
    # Repeats are ignored: the first unlock time is kept.
    with db() as con, con:
        con.execute(
            "INSERT OR IGNORE INTO achievements (name, achievement_id, unlocked_at) VALUES (?, ?, ?)",
            (user, body.achievement_id, datetime.now(timezone.utc).isoformat()),
        )
    return {"success": True}


class PasswordIn(BaseModel):
    name: str
    passphrase: str = Field(min_length=1)


@app.post("/api/admin/set_password")
def admin_set_password(body: PasswordIn, _=Depends(require_admin)):
    name = body.name.strip().lower()
    if name not in SS.config:
        raise HTTPException(400, "Unknown user")
    with db() as con, con:
        con.execute(
            "INSERT INTO logins (name, hash) VALUES (?, ?)"
            " ON CONFLICT(name) DO UPDATE SET hash = excluded.hash",
            (name, generate_password_hash(body.passphrase)),
        )
    return {"success": True, "name": name}


@app.get("/api/admin/games")
def admin_games(_=Depends(require_admin)):
    with db() as con:
        rows = con.execute("SELECT game, enabled FROM games").fetchall()
    enabled = dict(rows)
    return {
        "games": [
            {"game": g, "title": title, "name": name, "enabled": bool(enabled.get(g, 0))}
            for g, (title, name, _) in GAMES.items()
        ]
    }


class GameIn(BaseModel):
    game: str
    enabled: bool = True


@app.post("/api/admin/set_game")
def admin_set_game(body: GameIn, _=Depends(require_admin)):
    known_game(body.game)
    with db() as con, con:
        con.execute(
            "INSERT INTO games (game, enabled) VALUES (?, ?) ON CONFLICT(game) DO UPDATE SET enabled = excluded.enabled",
            (body.game, int(body.enabled)),
        )
    return {"success": True, "game": body.game, "enabled": body.enabled}


class LiveIn(BaseModel):
    live: bool


@app.get("/api/admin/draw_live")
def admin_get_draw_live(_=Depends(require_admin)):
    return {"live": draw_live()}


@app.post("/api/admin/draw_live")
def admin_set_draw_live(body: LiveIn, _=Depends(require_admin)):
    with db() as con, con:
        con.execute(
            "INSERT INTO settings (key, value) VALUES ('draw_live', ?)"
            " ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            ("1" if body.live else "0",),
        )
    return {"success": True, "live": body.live}


class ArchiveIn(BaseModel):
    label: str = Field(pattern=r"^[A-Za-z0-9_-]{1,32}$")


@app.post("/api/admin/archive_scores")
def admin_archive_scores(body: ArchiveIn, _=Depends(require_admin)):
    path = archive_scores_path(body.label)
    if path.exists():
        raise HTTPException(409, "Archive with this label already exists")
    with db() as con:
        rows = con.execute(
            "SELECT id, game, name, score, created_at FROM scores ORDER BY game, score DESC, id"
        ).fetchall()
    path.parent.mkdir(parents=True, exist_ok=True)
    data = [
        {"id": r[0], "game": r[1], "name": r[2], "score": r[3], "created_at": r[4]}
        for r in rows
    ]
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2))
    return {"success": True, "label": body.label, "rows": len(data), "path": str(path)}


@app.post("/api/admin/reset_all_scores")
def admin_reset_all_scores(_=Depends(require_admin)):
    with db() as con:
        has_rows = con.execute("SELECT COUNT(*) FROM scores").fetchone()[0]
    if has_rows and not any(
        archive_scores_path(lbl).exists() for lbl in ARCHIVE_LABELS()
    ):
        raise HTTPException(409, "Archive the scores before resetting")
    with db() as con, con:
        con.execute("DELETE FROM scores")
    return {"success": True}


def ARCHIVE_LABELS():
    base = archive_scores_path("x").parent
    return (
        [p.stem.removeprefix("scores-") for p in base.glob("scores-*.json")]
        if base.exists()
        else []
    )


@app.post("/api/admin/reset_scores")
def admin_reset_scores(body: GameIn, _=Depends(require_admin)):
    known_game(body.game)
    # Badges belong to the game, so a playtest reset clears them too.
    with db() as con, con:
        con.execute("DELETE FROM scores WHERE game = ?", (body.game,))
        con.execute(
            "DELETE FROM achievements WHERE achievement_id LIKE ?", (body.game + ":%",)
        )
    return {"success": True, "game": body.game}


@app.get("/api/admin/snapshots")
def admin_list_snapshots(_=Depends(require_admin)):
    return {"snapshots": list_snapshots()}


@app.post("/api/admin/snapshots")
def admin_create_snapshot(_=Depends(require_admin)):
    path = create_snapshot()
    return {"success": True, "snapshot": os.path.basename(path), "path": path}


class SnapshotIn(BaseModel):
    name: str


@app.post("/api/admin/snapshots/restore")
def admin_restore_snapshot(body: SnapshotIn, _=Depends(require_admin)):
    global SS
    try:
        restore_snapshot(body.name)
    except FileNotFoundError:
        raise HTTPException(404, "Snapshot not found")
    SS = load_draw()
    init_db()
    return {"success": True, "snapshot": body.name}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app:app", port=5000, reload=True)
