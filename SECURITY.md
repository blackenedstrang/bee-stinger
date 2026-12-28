# Security

Only the newest version of the game, at the main address, gets security fixes. The older versions under addresses such as `/v1.0/` stay as they are, but all versions use the same API, so a fix of the server protects them too.

## Report a problem

Please do not open a public issue. Use **Security > Report a vulnerability** on the GitHub page of this repository. Only the owner can read such a report.

Never put a secret code of a player (`BEE-XXXX-XXXX-XXXX`) into a report. It opens the progress of that player.

## What is secret and what is not

- The secret code of a player is the only key to the online data. The server stores only a hash of it.
- The repository and the page need no token of Cloudflare. Never commit one. The files `.env` and `.dev.vars` are in `.gitignore`.
- The `database_id` in `wrangler.jsonc` is a name and not a key. Without access to the Cloudflare account it opens nothing.
- The code of a browser game is always visible to the player, and the scores come from the browser. The server refuses only impossible scores.
