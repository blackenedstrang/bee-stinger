# Put Bee Stinger on the internet

The game is a set of static files, so Cloudflare Pages can host it for free. No server and no database are necessary. There are two ways. The first way publishes each new version by itself after a `git push`. The second way needs no connection to GitHub: you build the game on your computer and upload the folder.

## Way 1: connect the GitHub repository

1. Push the repository to GitHub.
2. Open <https://dash.cloudflare.com> and sign in.
3. Open **Workers & Pages** and select **Create application**.
4. Cloudflare shows Workers first. At the bottom of the page, select the link to Cloudflare Pages (**Get started** or **Continue to Pages**), and then **Import an existing Git repository**.
5. Select GitHub, give Cloudflare access to the `bee-stinger` repository only, select it, and select **Begin setup**. If the next form has no field **Build output directory**, you are in the form for Workers. Go back to step 3.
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

1. Install Node 26 from <https://nodejs.org>, and open a terminal in your copy of this repository. Run `npm ci` and `npm run build`. The game is then in the `dist` folder.
2. In **Workers & Pages**, select **Create application**, then **Get started** (the Pages link at the bottom), and then **Drag and drop your files**.
3. Enter a project name and drag the `dist` folder onto the page.
4. Select **Deploy site**. If **Save and Deploy** shows after the upload, select it.

For a new version, open the project, select **Create a new deployment**, select **Production**, drag the new `dist` folder, and select **Save and Deploy**. A project that starts with an upload cannot change to Git later. You must then make a new project.

## Put the game on the iPad

1. Open the address in Safari on the iPad.
2. Wait until the title page shows and the iPad is connected to Wi-Fi. The game stores all its files in the background, which usually takes a few seconds.
3. Touch the Share button. If **Add to Home Screen** does not show, touch **View More**. Touch **Add to Home Screen**, make sure that **Open as Web App** is on (older versions of iPadOS do not show this switch), and touch **Add**.
4. Start the game from the new icon one time while the iPad is still on Wi-Fi. It then fills the whole screen and also works without the internet.

The game in Safari and the game from the Home Screen each keep their own progress. Use the Home Screen icon from the start, so that no progress is lost.

A new version comes in two steps. The first start after an update downloads the new files, and the next start uses them.

## Who can see the game

Anyone who knows the address can open the game. The file `public/_headers` asks search engines not to list it. The game contains no names or photos, sends nothing to anyone, and stores progress only on the iPad.

If you want to lock the page with a login, use Cloudflare Access. The simple switch locks only the preview addresses, so do all these steps:

1. Open the Pages project, select **Settings**, and select **Enable access policy**.
2. Select **Manage** on the new policy.
3. Under **Access > Applications**, select the project, and then **Configure**.
4. Under **Public hostname**, delete the `*` in the **Subdomain** field, and select **Save**. If an error shows, change the application name first.
5. Go back to **Settings > General** in the Pages project and select **Enable access policy** again. This locks the previews too.
6. Open the main address in a private window, and make sure that a login page shows.

The offline start can stop working when that login ends, so test it on the iPad.

## If something does not work

- The build fails with a message about Node: make sure that `NODE_VERSION` is set.
- The old version still shows: close the game fully, open it, wait some seconds, and open it again.
- There is no sound: raise the volume and touch the screen once. Safari permits sound only after the first touch.
