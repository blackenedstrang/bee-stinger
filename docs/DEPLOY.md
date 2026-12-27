# Put Bee Stinger on the internet

The game is a set of static files, so Cloudflare can host it for free. No server and no database are necessary. Cloudflare has two services for this, Workers and Pages. This guide uses Workers, because Cloudflare recommends it for new projects that connect to a Git repository. The file `wrangler.jsonc` holds the configuration for it.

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

The game in Safari and the game from the Home Screen each keep their own progress. Use the Home Screen icon from the start, so that no progress is lost.

## Who can see the game

Anyone who knows the address can open the game. The file `public/_headers` asks search engines not to list it. The game contains no names or photos, sends nothing to anyone, and stores progress only on the iPad.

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
- There is no sound: raise the volume and touch the screen once. Safari permits sound only after the first touch.
