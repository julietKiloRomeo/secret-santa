# AGENTS.md: Project Constitution for AI Assistants

We use uv to manage python environments and npm to manage javascript.

We use pytest for python testing and local playwright for frontend testing.
When adding new functionality ALWAYS start by adding or updating automated
tests before the implementation—no separate approval step is needed.

We keep as much application logic as possible on the python side - use
fastapi for that. UX takes precedence over that principle, if fast interactions
are important, for example for mini games, put everything in the js side.
Prefer python, but UX is king.

During development we prefer sqlite for the database, but are open to
expand to postgres or mongo later.

We use ruff for python and Prettier for js.

When running commands on the python side we use "uv run ..." we do NOT
activate the environment.

We use uv add to add python packages. We do NOT use pip.

Use Jest and React Testing Library. All new components must have at
least 80% test coverage for critical paths.

Run the full test suite only when the user asks for it. Fast changes matter more
than a full run after every edit. Running single test files as a development aid
is fine when it helps. Commit after each change.

Note: Commit each logical change as its own commit so it's easy to review and revert if needed.

## Project facts (keep current)

- Deploy: Render builds the `Dockerfile` from `main`. Set env vars in the Render dashboard, not in git.
- Logins: password hashes live in the `logins` table of `scores.sqlite3`. Admins change them at `/admin`. `LOGIN_<name>` env vars only seed an empty table on first start, so later edits in Render do nothing. To check or reset a passphrase on Render, run `uv run python scripts/check_login.py <name>` (add `--set` to store a new one) in the Shell. Never store or print plaintext passphrases.
- Draw: made locally with `uv run python scripts/draw.py --year <year>`. Commit only `secret-santa-<year>.enc` (base64, obfuscation only). The `.json` is gitignored. Do not redraw on the server.
- `DRAW_LIVE=1` reveals real recipients. Unset or `0` shows a placeholder.
- Full suite is `uv run pytest` and `npx jest`; run it only when the user asks. When you do, do not chain a push after `| tail`; check the exit code.
- Commit data files (draws, exports, DBs) only after asking the user.
