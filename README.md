# Secret Santa Web App

A lightweight Secret Santa web app that lets participants securely log in with their name and a passphrase (xkcd‑style multi‑word sequence) and see who they’re gifting to. Pairings are generated with constraints (no self, no spouse, no repeats from prior years) and stored per year.

## Overview

- Backend: FastAPI server exposing a login API, score API, admin API and Jinja templates (`app.py`).
- Assignment logic: `secret_santa.py` generates valid assignments using `couples.yaml` and `previous.yaml`, then saves to `secret-santa-<year>.json`.
- Frontend: `templates/index.html` + `static/styles.css` provides a festive login and reveal screen.

See `SPECS.md` for a full, test-driven specification of the app surface (APIs, pages, mini-games, and admin behavior).
- Data: Current year’s assignments in `secret-santa-2024.json`. Couples and previous pairings are YAML files.

### Mini-games & high scores

The four advent games are Phaser 4 scenes (vendored in `static/vendor/`, no bundler). Each game keeps its rules in a pure module with Jest tests, and its view draws the state and handles input:

- `static/snake_core.js`, `static/anden_core.js`, `static/jingle_bell_rules.js`, `static/reindeer_core.js` — rules, no rendering.
- `static/forste_advent.js`, `static/anden_advent.js`, `static/jingle_bell_hero.js`, `static/reindeer_rush.js` — Phaser scenes.
- `static/arcade_scene.js` — the shared score screen. Loads the top 10 from `/api/scores/<game>`, asks for a name when the score qualifies (max 18 characters), and posts it.
- `static/arcade_scores.js` — score API calls and the top-10 rule.


## How It Works

1. `secret_santa.py` builds assignments ensuring:
   - You can’t draw yourself.
   - You can’t draw your spouse (from `couples.yaml`).
   - You can’t draw someone you gifted to in previous years (from `previous.yaml`).
2. `app.py` loads the saved assignments on startup and serves:
   - `GET /` renders the login page.
   - `POST /api/login` validates name + passphrase and returns your assigned recipient.

## Repo Layout

- `app.py` — FastAPI app and API.
- `secret_santa.py` — pairing generator and persistence helpers.
- `couples.yaml` — couples list used to avoid spouse draws.
- `previous.yaml` — historical receivers to avoid repeats.
- `secret-santa-2024.json` — current year’s assignments.
- `templates/index.html` — UI template.
- `static/styles.css` — app styling.
- `advent-3` — Jingle Bell Hero, a four-lane rhythm mini-game (`static/jingle_bell_hero.js`, rules in `static/jingle_bell_rules.js`). Scores post to `/api/scores/advent-3`.
- `advent-4` — Reindeer Rush endless runner (`static/reindeer_rush.js`; rules `static/reindeer_core.js`, seeded chunk levels with a reach guarantee in `static/reindeer_level.js`, smoothed vertical camera in `static/reindeer_camera.js`). Held/variable jump plus double jump, duck under icicles, jump or dash snowmen (+120), presents (+50). Phones play landscape only. Art in `static/sprites/rr2/` (see `PROVENANCE.md`). Scores post to `/api/scores/reindeer-rush`.
- `Dockerfile` — container build for production.
- `pyproject.toml` — Python project config and dependencies.

## Development

We use `uv` to manage Python environments. Do not activate virtualenvs manually; instead, run commands via `uv run ...`.

### Environment configuration

Only `SECRET_KEY` and the path settings (`DATA_DIR`, `DRAW_LIVE`, etc.) come from the environment. Put them in `.env` locally (see `.env.example`) or in the host's environment.

```
SECRET_KEY=<strong-random-hex>
```

Passwords are stored as Werkzeug hashes in the `logins` table of `scores.sqlite3`. On first start, an empty table is seeded from `LOGIN_<name>` env values (hashes from `scripts/hash_password.py`). After that the env values are ignored, so change passwords in the app (`/admin`). Plaintext is never stored.

You can use the `DATA_DIR` environment variable to point the app at a persistent directory (for example `/var/data`). When set, `.env`, `scores.sqlite3` (scores and login hashes), and the draw files live under that directory instead of the repo root.

### Set a user passphrase

Admins (`jimmy`, `ditte`) log in, open `/admin`, choose a participant, and enter a new passphrase. The hash is stored in the database right away, with no restart or redeploy.

To generate a hash by hand (for a first-deploy seed or a direct DB edit):

```
uv run python scripts/hash_password.py horse-staple-orange
```

Check or reset a passphrase on the server (Render Shell):

```
uv run python scripts/check_login.py jimmy          # prints source and MATCH / NO MATCH
uv run python scripts/check_login.py jimmy --set    # stores a new passphrase (asks twice)
```

The checker prints the source it used. `source=database` means the `logins` table is in charge, and a `LOGIN_<name>` value in Render is ignored. Use `--set` to replace a stale row. The script never prints a hash or a passphrase.

Login troubleshooting:

- **401 Invalid credentials:** run `check_login.py <name>`. If it says `NO MATCH`, use `--set` or change the password on `/admin`.
- **Stale row on Render:** the first deploy seeded the database, so later `LOGIN_*` edits do nothing. Fix with `--set`.
- **Locked out of admin:** run `check_login.py <admin> --set` in the Render Shell, or restore a snapshot from `/api/admin/snapshots/restore`.
- **500 on login:** check `SECRET_KEY` is set. The app won't start without it.

### Prerequisites

- Python 3.10+
- `uv` installed: https://github.com/astral-sh/uv

### Install dependencies

If you need to add or update deps, use `uv add` (not `pip`):

```
uv add fastapi uvicorn
```

### Run the app (dev)

```
uv run python app.py
```

The app listens on `http://localhost:5000` and serves the UI at `/`. It runs under uvicorn with the `app:app` target.

### Generate/refresh assignments

If you need to generate a new year’s assignments:

```
uv run python -c "from secret_santa import SecretSanta; ss=SecretSanta(2024); ss.draw(); ss.save()"
```

- Update the year as needed (e.g., `2025`).
- The file `secret-santa-<year>.json` will be created in the project root.
- `app.py` loads the file for the current year.

### Testing

- Python tests (pytest):

```
uv run pytest
```

- JavaScript rules tests (Jest): `npx jest`
- Browser tests (Playwright, starts its own server on port 5001 via `e2e/serve.sh`): `npx playwright test`

All public expectations are mirrored in `SPECS.md` which is kept in sync with the test-suite.

- Lint with `ruff` (if configured):

```
uv run ruff check .
```

## Production

There is a `Dockerfile` for production builds using Poetry inside the container (no local pip needed).

### Build the image

```
docker build -t secret-santa .
```

### Run the container

```
docker run --rm -p 5000:5000 \
  -e FLASK_APP=app.py \
  -e SECRET_KEY=change-me \
  secret-santa
```

- Access at `http://localhost:5000`.
- For security, set a strong `SECRET_KEY` via env and update `app.py` to read it (e.g., `app.secret_key = os.environ.get("SECRET_KEY", "dev-secret")`).

### Alternative production run (without Docker)

Run uvicorn directly for a host deployment:

```
uv run uvicorn app:app --host 0.0.0.0 --port 5000 --proxy-headers
```

### Deploying on Render

Render automatically detects the `Dockerfile`, so no extra build scripts are required:

1. Push your changes to the branch Render tracks (e.g., `main`).
2. In the Render dashboard create a **New Web Service**, connect your GitHub repo, and pick the branch.
3. Choose the **Docker** environment; Render will run `docker build` using the `Dockerfile` in the repo (no custom build command needed).
4. Set environment variables under **Environment**:
   - `SECRET_KEY` (required, strong random string).
   - `ENV_FILE` if you keep credentials in a non-default path.
   - `DATA_DIR` to point writable files (env, scores, matches) at a persistent directory like `/var/data`.
   - `DRAW_LIVE`, `SCORES_DB`, and `LOGIN_*` (first deploy seed only) as needed.
   - `DRAW_LIVE` stays unset (or `0`) until the draw should be revealed. Set it to `1` to show real recipients.
5. Expose port `5000` (Render auto-detects from the `EXPOSE 5000` directive). The Dockerfile starts uvicorn on port 5000.
6. (Optional) Add a persistent disk and mount it at `/app` if you want SQLite files (`scores.sqlite3`, `secret-santa-<year>.json`) to survive deploys. Otherwise, keep those files in git or move to a managed database.

Trigger a deploy by pushing a new commit; Render will rebuild the container and restart the service with the new image.

## Draw

The draw is made locally and committed in encoded form. It is hidden from accidental viewing only. The key is in the repo and this is not a security control.

- Draw: `uv run python scripts/draw.py --year 2026` writes `secret-santa-2026.json` (gitignored) and `secret-santa-2026.enc` (commit this). It refuses to overwrite without `--force` and writes nothing if a rule breaks.
- The server reads the `.enc` file, falling back to the repo copy when `DATA_DIR` lacks it.
- Until `DRAW_LIVE=1`, logins and `/lodtraekning` show a placeholder recipient.
- There is no redraw button in the app.

## Configuration

- Update `couples.yaml` to reflect current couples.
- Update `previous.yaml` with prior years’ draws.
- Regenerate assignments with `secret_santa.py` and commit the new `secret-santa-<year>.json`.
- Login codes live in `app.py` — avoid committing real codes; consider moving to env or a secure store.
- Admins: `jimmy` and `ditte` can access `/admin` to set passphrases and toggle games.
- To target a specific env file (useful in tests), set `ENV_FILE` to the path of the `.env` you want the app to load/update.

## Notes

- The app is FastAPI. Keep logic in Python where it is not UX-critical; game loops live in the browser for responsiveness.
- Games are Phaser 4 scenes. Rules live in pure modules (Jest), views in Phaser scenes (Playwright).

## Admin Usage

- Visit `/admin` after logging in as an admin (jimmy or ditte).
- The top navigation shows an Admin link only for admins once logged in.
- Set user passphrase: enter a first name and a new passphrase; the app stores a salted hash in the `logins` table immediately.
- Run current year’s matches: generates and saves `secret-santa-<year>.json` and hot-reloads assignments so subsequent logins see the new matches.
- Snapshot backups: use `/api/admin/snapshots` (GET/POST) to list or capture a date-stamped copy of `.env`, `scores.sqlite3` (includes login hashes), and every `secret-santa-<year>.json` file; restore via `/api/admin/snapshots/restore` with the snapshot name to bring the app back to that state, including reloading logins, scores, and match data, and keeping the files under `$DATA_DIR/snapshots` when `DATA_DIR` is set.
