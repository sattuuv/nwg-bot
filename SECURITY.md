# Security notes

## Committed `bot/.env` -- rotate and purge (action required by repo owner)

`bot/.env` was tracked in this repository. Removing it from the current tree
does **not** remove it from git history, and anyone who cloned/forked the repo
may already have a copy. Treat every credential that was in that file as
compromised:

1. Rotate/reset each one at its provider (Discord bot token, MongoDB user
   password / connection string, and anything else that was in the file),
   then put the new values only in your host's environment settings and a
   local, untracked `bot/.env`.
2. Purge the file from history (e.g. `git filter-repo --path bot/.env
   --invert-paths`) and force-push, or ask GitHub Support to purge cached
   views. History rewriting is deliberately **not** done by automation here:
   it rewrites every commit hash and needs the owner's go-ahead, and it is
   pointless until step 1 is done.
3. Set `ADMIN_PASSWORD` (12+ chars) and ideally `ADMIN_SESSION_SECRET` in the
   web app's environment. There is no default password anymore; login fails
   closed when `ADMIN_PASSWORD` is unset.

`.gitignore` now ignores `.env` files at every level (except `.env.example`
templates, which contain no values).
