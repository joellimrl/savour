# Savour

A personal cookbook for iPhone, Android and desktop browsers. Open the [live cookbook](https://joellimrl.github.io/savour/) to browse twelve recipes, plan meals and make a shopping list. No account is required.

[Phone preview](docs/phone.png) · [Desktop preview](docs/desktop.png)

## Check for app updates

Open the cloud button beside **Add recipe** and scroll to the bottom of **Cookbook sync**. Savour shows the app version and build number there. Select **Check for updates** while online. If a new build is ready, wait for local saves to finish and choose **Reload to update**. Updating keeps this browser paired and preserves local drafts. **Sync now** refreshes cookbook data separately.

If the version is missing, finish your edits and close and reopen Savour while online. The older app updates in the background and may need a second reload. Keep the site's storage intact.

## Optional sync

If you have a setup key, open the installed app or browser that you want to pair. Tap the cloud beside Add recipe and enter the key within 15 minutes. Use a new key for each browser.

Changes sync after a short delay, on return to the app, when the network reconnects or via Sync now. The cloud icon shows status. Disconnecting keeps the local copy. Clearing site data removes the device identity, so revoke the old key and pair again.

Savour compares both devices with the last synced copy. Independent recipes, favourites, meal dates and shopping items combine automatically. Different fields on one recipe can also merge. The original and English text stay together. If edits overlap, open **Cookbook sync → Review changes**. Choose **This device** or **Cloud** for each disputed item, then **Apply choices**. A deletion that conflicts with a new edit or meal also needs a choice. Newer changes invalidate earlier choices.

The cookbook holds **5 MB** including photos and both languages. Check usage under **Cookbook sync → Backup and restore**. If combined changes exceed the limit, sync pauses with both versions intact. Export a backup before freeing space. Reopen Savour on older devices to get the new version before working with large cookbooks. No re-pairing is needed.

## Recipe authors

Enter an optional **Author** when writing or importing a recipe. Select **Use for new recipes on this device** to remember the name. To change or clear your default, go to **Cookbook sync → Default author**. Each browser has its own default.

Use **Edit recipe** to change or clear one credit. Both languages share it, and you can search by name. Existing recipes stay uncredited until someone adds a name. Any editor can correct a credit. Authors are display names and do not control access.

## Recipe history

Open **Cookbook sync → Recipe history** on a paired device to search the shared activity log. You can also open **History** on a personal recipe. Each synced addition, edit, deletion and restore shows the time, paired device and optional default author of the editor. Names are self-reported. Offline edits synced together appear as one change.

Choose **Deleted** to find removed recipes. Open an entry to preview the saved photo, author, ingredients and steps in either available language. **Restore this version → Confirm restore** returns that recipe only. Previous favourites and meal placements removed by deletion stay removed. If another device saved in the meantime, sync and review again.

History begins with the next synced recipe change. The first edit preserves the previous recipe. There is no record of earlier activity. The shared log holds up to 500 entries and 8 MiB of recipe snapshots, with up to ten previous versions per recipe. Deleted recipes are available for up to 30 days. Older previews can expire sooner when the limits are reached. Export a cookbook backup for longer storage. The export contains the current cookbook only.

## Recover a draft

Wait for **Draft saved on this device** before closing Savour. On **My recipes**, choose **Resume** to pick up where you left off. **Add recipe** reopens the current new recipe. Each saved recipe can also have its own unfinished recipe edit and English edit. Closing the editor keeps your work. Choose **Discard draft → Discard** to remove it.

Drafts live in this browser or installed app. They can include the pasted text or share link, imported caption, prepared photo, author, measurements and English corrections. Only saved recipes enter cookbook sync, history and backups. Clearing site data removes drafts. If Savour warns that a draft is only in this tab, keep the tab open and check storage or other tabs.

Resuming never sends the post or translation request again. Retry an interrupted import or fill missing English when ready. If another device edited or deleted the recipe, Savour preserves independent changes and offers **Save a separate copy** for conflicts.

## Import a public post

On a paired device, choose **Add recipe → Link** and paste an Instagram post or Reel, a Xiaohongshu (Rednote) link, or a share message containing one link. If the device was paired before imports were available, sync your changes first, then disconnect and pair with a fresh setup key.

Savour checks known post links before fetching, ignoring tracking parameters. Different short links may need a lookup. A matching title, ingredient list and steps in either saved language also trigger a warning. **Open saved recipe** takes you to the existing copy. Choose **Import anyway** or **Review anyway** for another dish from that post. When entering a matching recipe by hand, choose **Keep both** before saving a separate copy.

For link import Savour sends the link to the sync service. The importer reads the public caption and tries to fetch the post's preview image. When ingredients or directions are missing, it can also read on-screen text from up to the first two minutes of a public MP4 (32 MiB maximum). This can take about a minute. Private posts, login prompts and videos without accessible text may produce a partial draft or no recipe.

Check the draft against the post, especially quantities, temperatures and timing. Check the suggested minutes and servings, fill in any blanks and choose **Save recipe**. A stated total and serving count take priority. Timed steps can overlap or omit prep. If the post gives a yield, the draft starts with one piece per serving. The saved recipe keeps a link to the post. The full caption, detected text and video are excluded from the cookbook. Imports preserve the source language and skip audio.

## Recipe photos

Use **Add photo** to choose an image on a personal recipe. A supported post thumbnail becomes the default cover. Change it or remove it before or after saving. An unavailable image won't block import. Savour resizes the image on the device, re-encodes a compact JPEG without camera metadata and stores that copy with the recipe. It syncs with the cookbook. Keep the original file separately.

## Views and languages

Use the button next to Sort to switch between the photo grid and a compact list without images. The view is remembered on this device.

**Add recipe → Paste text** recognises Ingredients / Steps, 食材 / 做法 and 材料 / 步驟. With **Translate Chinese during import** checked, paste and link imports request English before review. Uncheck it to import the original alone. You can also open a saved recipe and choose **Add English**.

Online translation is included with cookbook access on paired devices. Open the cloud icon and choose **Sync now** to refresh availability. Existing keys work without re-pairing. If you already imported a draft, reopen **Add recipe** on the same device after syncing. Choose **Translate with Azure** to fill missing English while preserving edits.

- A paired, authorised browser with Azure enabled sends only unique Chinese title, ingredient and step lines through the sync service for translation. The service checks the Global Translator F0 account before each batch. A failed check or exhausted quota stops online translation. There is no paid fallback.
- Without that connection, a supported browser can translate on device and may download a language pack. A small offline glossary can fill common phrases when neither service is available.
- Review the English beside each original. Check units, times, temperatures and wording. Fill missing lines or turn off **Save English alongside the original**. Savour asks before another import replaces unfinished recipe details.
- Change quantities in the original. Recognised numeric edits carry over to English. Reworded lines require review, and filling missing lines preserves your edits. The recipe stores the two texts with shared servings, yield and minutes. Switch languages while cooking without losing your step. Search works in both languages. Viewing saved recipes and shopping never calls a translator.

## Shopping list

**Clear bought** removes checked items. **Clear all** asks for confirmation before removing both checked and unchecked items. Clearing syncs across paired devices and leaves recipes, favourites and the meal plan intact. Recipe history cannot restore shopping items.

Open **Shopping list → Shop at FairPrice** for the items you still need. Tap a search term to open FairPrice. The pencil lets you refine the search or paste a FairPrice product page to use next time. Saved matches live in this browser. Reset a match to return to the suggested search. Use **Copy list** to copy unchecked items with their original quantities.

Savour removes measures and common preparation notes from searches. It recognises common Chinese ingredient names and can use a saved English translation. Opening the shopping panel makes no request to FairPrice. Only tapping an external link opens the store. Choose products, add them to the cart and check out on FairPrice. Savour does not read prices, store credentials or cart contents.

The app uses a local set of ingredient illustrations in recipes, cooking mode and shopping lists. Unknown items keep their original text and show a basket. No image generation service or download is required for individual ingredients.

## Try it locally

Use Node 22.22 or newer on the 22 or 24 release line.

```sh
npm ci
npm run build
npm run preview -- --host 0.0.0.0
```

Open the preview's network URL from a phone on the same trusted Wi-Fi. Keep the preview computer awake. Plain HTTP on a LAN supports testing the interface. Offline caching requires localhost or HTTPS. Serve the contents of `dist/` from a static HTTPS host for installation. On iPhone, use Safari → Share → Add to Home Screen → Open as Web App. On Android, choose Install app or Add to Home screen in Chrome.

## Walkthrough

- Search for “farfalle”, open the recipe and change servings from two to three. The pasta quantity changes from 180 g to 270 g.
- Add the recipe to a date. In Meal plan, use the cart to send the scaled ingredients to Shopping list. Check off an item, then reload.
- Tap Add recipe → Paste text. Paste the example below, review the fields and confirm the time and portions. Custom recipes can be edited and deleted. The 12 illustrated samples are read-only.
- Tap Start cooking to follow one step at a time.

```text
Kaya toast
Ingredients
2 slices bread
1 tbsp kaya
Steps
Toast the bread.
Spread kaya over one slice and sandwich the slices together.
```

## Scope

Paste text splits labelled text locally and works without pairing. Link imports require an internet connection. Simple measured amounts such as 250 g flour, 250克面粉 and 面粉250克 scale from the original. Ranges, multiple amounts on one line and unrecognised measures can remain unchanged. Verify these before shopping. Matching bilingual ingredient pairs can merge in the list. Savour does not convert units.

Custom recipes, favourites, plans and groceries use browser storage. Savour moves larger cookbooks to IndexedDB after the first successful save beyond 800 kB and keeps a separate recovery copy there. Each browser, origin and installed copy may have separate data. Clearing site data removes changes. Devices paired to the same cookbook share changes. Open **Cookbook sync → Backup and restore** to export a JSON file or preview a restore. An export excludes pairing credentials. Restoring replaces the local book and syncs that change. Save a separate file before changing devices or clearing site data. Sample [photos](PHOTOS.md) and fonts are bundled locally.

## Verification

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:browser
```

Playwright runs headless against the production build. The offline test closes a dedicated HTTP server before reloading and checks that the navigation came from the service worker.
