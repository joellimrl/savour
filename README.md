# Savour

A personal cookbook for iPhone, Android and desktop browsers. Open the [live cookbook](https://joellimrl.github.io/savour/) to browse twelve recipes, plan meals and make a shopping list. No account is required.

[Phone preview](docs/phone.png) · [Desktop preview](docs/desktop.png)

## Optional sync

If you have a setup key, open the installed app or browser that you want to pair. Tap the cloud beside Add recipe and enter the key within 15 minutes. Use a new key for each browser.

Changes sync after a short delay, on return to the app, when the network reconnects or via Sync now. The cloud icon shows status. A conflict asks you to choose one complete cookbook. Disconnecting keeps the local copy. Clearing site data removes the device identity, so revoke the old key and pair again.

## Import a public post

On a paired device, choose **Add recipe → Link** and paste an Instagram post or Reel, a Xiaohongshu (Rednote) link, or a share message containing one link. If the device was paired before imports were available, sync your changes first, then disconnect and pair with a fresh setup key.

Only the link is sent for processing. The importer reads the public caption. When ingredients or directions are missing, it can also read on-screen text from up to the first two minutes of a public MP4 (32 MiB maximum). This can take about a minute. Private posts, login prompts and videos without accessible text may produce a partial draft or no recipe.

Check the draft against the post, especially quantities, temperatures and timing. Enter minutes and servings, then choose **Save recipe**. The saved recipe keeps a link to the post. The full caption, detected text and video are excluded from the cookbook. Imports preserve the source language and skip audio.

## FairPrice shopping

Open **Shopping list → Shop at FairPrice** for the items you still need. Tap a search term to open FairPrice. The pencil lets you refine the search or paste a FairPrice product page to use next time. Saved matches live in this browser. Reset a match to return to the suggested search. Use **Copy list** to copy unchecked items with their original quantities.

Savour removes measures and common preparation notes from searches. It recognises common Chinese ingredient names. Opening the shopping panel makes no request to FairPrice. Only tapping an external link opens the store. Choose products, add them to the cart and check out on FairPrice. Savour does not read prices, store credentials or cart contents.

The app uses a local set of ingredient illustrations in recipes, cooking mode and shopping lists. Unknown items keep their original text and show a basket. No image generation service or download is required for individual ingredients.

## Try it locally

Use Node 22.22 or newer on the 22 or 24 release line.

```sh
npm ci
npm run build
npm run preview -- --host 0.0.0.0
```

Open the preview's network URL from a phone on the same trusted Wi-Fi. The Mac must stay awake. Plain HTTP on a LAN supports testing the interface. Offline caching requires localhost or HTTPS. Serve the contents of `dist/` from a static HTTPS host for installation. On iPhone, use Safari → Share → Add to Home Screen → Open as Web App. On Android, choose Install app or Add to Home screen in Chrome.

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

Paste text splits labelled text locally and works without pairing. Link imports require an internet connection. Quantities must be leading numbers or fractions separated from the ingredient by a space. Shopping items merge when the remaining text matches, ignoring case. Units are not converted. The meal plan is a dated list.

Custom recipes, favourites, plans and groceries use browser local storage. Each browser, origin and installed copy may have separate data. Clearing site data removes changes. Devices paired to the same cookbook share changes. No separate backup or account recovery service is included. Sample [photos](PHOTOS.md) and fonts are bundled locally.

## Verification

```sh
npm test
npm run build
npx playwright install chromium webkit
npm run test:browser
```

Playwright runs headless against the production build. The offline test closes a dedicated HTTP server before reloading and checks that the navigation came from the service worker.
