# Put Bee Stinger on the internet

The game is a set of static files with a small API for the online progress and the list of the best bees. The free plan of Cloudflare is enough for a small number of players. Cloudflare has two services for this, Workers and Pages. This guide uses Workers, because Cloudflare recommends it for new projects that connect to a Git repository. The file `wrangler.jsonc` holds the configuration for it.

After the setup, each push to `main` puts a new version online.

## Set it up one time

1. Push the repository to GitHub.
2. Open <https://dash.cloudflare.com> and sign in, or make a free account.
3. Open **Workers & Pages** and select **Create application**.
4. Select **GitHub**. Give Cloudflare access to the `bee-stinger` repository only, and select the repository.
5. Fill in the form. If a field does not show, look for it later in **Settings > Build** of the Worker.

   | Field | Value |
   |---|---|
   | Name | `bee-stinger` |
   | Git branch | `main` |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler deploy` |
   | Root directory | leave it empty |

   The name must be the same as `name` in `wrangler.jsonc`. If it is different, the build fails.
6. Select **Save and Deploy**, and wait until the build ends.
7. Open the address of the Worker. It looks like `https://bee-stinger.<your subdomain>.workers.dev`.

## The database

The API is one Worker script, `src/server/worker.ts`. It runs only for addresses that start with `/api/`. Its data is in the D1 database `bee-stinger`. The binding is in `wrangler.jsonc`.

- The Worker makes the tables itself when they are missing. The schema is in `src/server/schema.ts`. You do not have to run a migration.
- The preview of a pull request has no database, so that it cannot change the real one. Its API answers with the error 503, and the game goes on without it.
- The documentation of Cloudflare does not list a right for D1 in the API token that it makes for builds. If a deployment fails with a message about D1 or about permissions, open **My Profile > API Tokens** in the dashboard, and add **Account > D1 > Edit** to the token of the build.

After the first deployment, open `https://<your address>/api/scores?mode=normal`. An answer that starts with `{"top":` shows that the API and the database work.

### Look at the players, and change or delete one

Only you can do this, because it needs your Cloudflare account. Sign in one time with `npx wrangler login`. This command shows the players with their stats:

```sh
npx wrangler d1 execute bee-stinger --remote --command "SELECT p.id, p.name, json_extract(p.save, '$.finished') AS finished, json_extract(p.save, '$.honey') AS honey, sum(t.won) AS won, sum(t.bosses) AS bosses, sum(t.bears) AS bears, sum(t.seconds) / 60 AS minutes, max(t.normal) AS normal, max(t.hard) AS hard, max(t.round) AS round FROM players p LEFT JOIN stats t ON t.player_id = p.id AND t.gen = json_extract(p.save, '$.gen') GROUP BY p.id ORDER BY p.updated_at DESC LIMIT 40"
```

To give a player with a bad name another one, put the `id` from the list into this command. The game on the iPad takes the new name at its next start:

```sh
npx wrangler d1 execute bee-stinger --remote --command "UPDATE players SET name = 'Brave Honey Bee' WHERE id = 'PLAYER_ID'"
```

To delete the player with the progress, the stats, and all scores, use this command. The progress on the iPad stays there:

```sh
npx wrangler d1 execute bee-stinger --remote --command "DELETE FROM players WHERE id = 'PLAYER_ID'"
```

To delete only one score from the list of the best bees, use `DELETE FROM scores WHERE player_id = 'PLAYER_ID' AND mode = 'normal'`. For the other list, use `'hard'`.

### Limits

- For each internet address (for IPv6, for each /64 network): 120 calls a minute, and 10 calls a minute that make a player or use a code. For all players of one Cloudflare location together: 20 new players a minute. Cloudflare counts approximately, and for each of its locations. The numbers are in `wrangler.jsonc`.
- The free plan of Cloudflare has its own limits for each day. When one is reached, the API stops until the next day, and the game goes on with the progress on the iPad.

## Put out a new version

Push to `main`. Cloudflare builds the game and puts it online. You can follow the build on the page of the Worker in the dashboard. If a build fails, the old version stays online.

You do not have to clear a cache:

- Cloudflare and the browser ask for the newest page at each visit. Files with a long storage time get a new name when their content changes. The rules are in `public/_headers`.
- The iPad stores the whole game for play without the internet. The game looks for a new version when it starts, when it comes back to the front, and every 20 minutes. It then loads itself again, but only on the title page or on the map, never in the middle of a level. The progress of the player stays.

If the game has its own domain on Cloudflare, do not add Cache Rules for it. They can keep old files.

## Versions

The newest version is at the main address. Each older version has its own address, for example `/v1.0/`. The title page shows the version number, and a touch on it opens the list of all versions.

To start the next version:

1. Check out the release commit of the version that is online, and run `npm run build`.
2. Run `node tools/archive.mjs 1.1 2026-12-27 "Short text for the list"`. This copies the build to `versions/v1.1` and adds it to `versions/list.json`.
3. Set the new version number in `package.json`.
4. Open a pull request, and merge it into `main`.

To go back to an older version for all players, revert the merge commit of the pull request on GitHub. Cloudflare then builds the state before it. Each release also has a Git tag, for example `v1.0`.

## Put the game on the iPad

1. Open the address in Safari on the iPad.
2. Wait until the title page shows and the iPad is connected to Wi-Fi. The game stores all its files in the background, which usually takes a few seconds.
3. Touch the Share button. If **Add to Home Screen** does not show, touch **View More**. Touch **Add to Home Screen**, make sure that **Open as Web App** is on (older versions of iPadOS do not show this switch), and touch **Add**.
4. Start the game from the new icon one time while the iPad is still on Wi-Fi. It then fills the whole screen and also works without the internet.

The game in Safari and the game from the Home Screen each keep their own progress. To bring the progress from one to the other, or to a second iPad, open **Settings** in the first one and write down the secret code. The second one asks for a name at its first start. Touch **I have a code** there, or later **Use a code** in the settings.

## Who can see the game

Anyone who knows the address can open the game. The file `public/_headers` asks search engines not to list it. The game has no login and asks for no personal data.

At the first start, the player types a name. The page asks for a fun name and not for the real one, but the game cannot know if somebody types a real name. So choose the name together with your child. The name can have up to 18 letters, digits, spaces, hyphens, and apostrophes. More than four digits, links, and some bad words are not permitted. The list of bad words is small and does not stop everything.

The game keeps the progress on the iPad. When the player has a name, the game also sends the progress to the database. The database holds:

- a random number for the player, and the name.
- the progress, the settings, the stats (for example bears stung and time played), the best endless scores, and the times of the first and the last change.
- a random text for each iPad, so that the stats of two iPads add up.
- a hash of the secret code. The code itself is only on the iPad.

The database holds no internet address. For the limits, the Worker gives Cloudflare a hash of the address and the date, and does not store it. Cloudflare itself sees the address of each visitor, as each web host does.

Anyone who can open the game can see the list of the best bees, with names and scores. Anyone who knows the secret code of a player can load and change the progress of that player. **Settings > Delete my online data** in the game deletes the player, the progress, the stats, and the scores from the database. D1 keeps older states for up to 7 days on the free plan, so that the owner can restore them.

If you want a login in front of the game, use Cloudflare Access:

1. Open **Workers & Pages** and find the card **Protect all Workers**. This locks every Worker in your account.
2. Select **Enable Access**, and then **All traffic**.
3. Under **Authentication policy**, permit only your own email addresses.
4. Select **Enable Access**, and then **Apply Access**.
5. Open the address in a private window, and make sure that a login page shows.

When that login ends on the iPad, the game possibly cannot load new versions until you sign in again. So test it on the iPad.

## If something does not work

- The build fails with a message about the name: make sure that the name of the Worker is the same as `name` in `wrangler.jsonc`.
- The build fails with a message about Node: open **Settings > Build** of the Worker, and add the build variable `NODE_VERSION` with the value `26`.
- The old version still shows: make sure that the build ended and that the iPad is on Wi-Fi. Then open the game, wait some seconds on the title page, and it loads the new version.
- "Best bees" says that the bees cannot get there: open `/api/scores?mode=normal` in the browser. The error `no_database` shows that the Worker has no binding to the database. The error `busy` or `try_later` goes away by itself in most cases.
- There is no sound: raise the volume and touch the screen once. Safari permits sound only after the first touch.
