# Stock footage from Pexels

Pexels clips are free to use, also commercially. You may not hand them on as they are, so **do not commit downloaded clips to a public repository**. `films/*/media/` is ignored by git for that reason. Read the [licence](https://www.pexels.com/license/) yourself before you publish.

## With a key (quick)

1. Make a free account and get a key at [pexels.com/api](https://www.pexels.com/api/).
2. Put it in `.env` as `PEXELS_API_KEY=...`
3. Search. The results open as a page you can look through; move the mouse over a clip to play it.

```bash
npm run pexels -- "camel caravan desert"
npm run pexels -- "old book pages" --portrait
npm run pexels -- "temple columns" --photos
```

4. Open `pexels-results.html` in your browser and choose.
5. Download by number. The credit is written to `media/credits.json` once the clip is complete.

```bash
npm run pexels -- get 1234567 my-film
npm run pexels -- "desert wind" --avoid films/my-film/media/credits.json   # hides clips you already use
```

The standard limit is 200 requests per hour and 20,000 per month.

The download is streamed to a temporary file and checked (complete, an MP4, at most 2 GB; it gives up when nothing arrives for a minute, so a slow connection is fine) before it gets its name and its credit, so an interrupted download leaves nothing half-written behind. When Pexels answers "too many requests" or has a server error, the request is tried at most twice more; a wrong key (401) is reported at once. The key is sent only to the Pexels API, never to the video host, and never printed.

## By hand in the browser (no key)

1. Open [pexels.com/videos](https://www.pexels.com/videos/) and search in English. Set *Orientation* to horizontal or vertical.
2. Play the clip to the end.
3. Open the arrow next to *Free download* and take Full HD (1920×1080, or 1080×1920).
4. Save it in `films/my-film/media/` and note the page address and the name of the maker.

## Search words that work

Search for the **picture**, not the idea. Not "jealousy" but "hands clenched dark". Not "famine" but "cracked dry soil wind".

## Check every clip

- Modern things: cars, cables, watches, sunglasses, trainers, drones, plastic
- Tourists and their clothes
- Logos, flags, readable signs
- The right place: not every desert is Egypt
- Is it already in your film?

In `edit.json`, use `from` to start at the good second and keep clips short, 2 to 4 seconds.
