# Put Bee Stinger on the internet

The game is a set of static files, so Cloudflare Pages can host it for free. No server and no database are necessary. There are two ways. The first way publishes each new version by itself after a `git push`. The second way needs only a folder on your computer.

## Way 1: connect the GitHub repository

1. Push the repository to GitHub.
2. Open <https://dash.cloudflare.com> and sign in.
3. Open **Workers & Pages** and select **Create application**.
4. Select the **Pages** tab, and then **Connect to Git**. Cloudflare shows Workers first, so the Pages choice can be a small link on this page.
5. Give Cloudflare access to the `bee-stinger` repository only, and select it.
6. Fill in the build form:

   | Field | Value |
   |---|---|
   | Project name | a name that is hard to guess, for example `bee-stinger-` and some letters |
   | Production branch | `main` |
   | Framework preset | None |
   | Build command | `npm run build` |
   | Build output directory | `dist` |

7. Add the environment variable `NODE_VERSION` with the value `26`, because the build tools need a new version of Node.
8. Add the environment variable `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD` with the value `1`. The tests do not run on Cloudflare, so the build does not need the test browsers.
9. Select **Save and Deploy**. After the build, the page shows the address `https://<project name>.pages.dev`.

Each push to `main` now makes a new version. A push to another branch makes a preview with its own address.

## Way 2: upload the folder

1. Run `npm ci` and `npm run build` on your computer. The game is then in the `dist` folder.
2. In **Workers & Pages**, select **Create application**, the **Pages** tab, and then **Upload assets** (also named Direct Upload).
3. Enter a project name and drag the `dist` folder onto the page.
4. Select **Deploy site**.

For a new version, open the project, select **Create new deployment**, and drag the new `dist` folder. A project that starts with an upload cannot change to Git later. You must then make a new project.

## Put the game on the iPad

1. Open the address in Safari on the iPad.
2. Wait until the title page shows and the iPad is connected to Wi-Fi. The game stores all its files in the background, which usually takes a few seconds.
3. Touch the Share button, and then **Add to Home Screen**.
4. Start the game from the new icon. It then fills the whole screen and also works without the internet.

The game in Safari and the game from the Home Screen each keep their own progress. Use the Home Screen icon from the start, so that no progress is lost.

A new version comes in two steps. The first start after an update downloads the new files, and the next start uses them.

## Who can see the game

Anyone who knows the address can open the game. The file `public/_headers` asks search engines not to list it. The game contains no names or photos, sends nothing to anyone, and stores progress only on the iPad.

If you want to lock the page, use Cloudflare Access: open the Pages project, select **Settings**, and turn on the access policy. A login then shows before the game. The offline start can stop working when that login ends, so test it on the iPad.

## If something does not work

- The build fails with a message about Node: make sure that `NODE_VERSION` is set.
- The old version still shows: close the game fully, open it, wait some seconds, and open it again.
- There is no sound: raise the volume and touch the screen once. Safari permits sound only after the first touch.
