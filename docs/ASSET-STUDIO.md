# Browser-first Asset Studio

No provider accounts, API keys or extra npm packages are needed to start the local asset manager. Use Node.js 20+ and a web browser. Your browser's normal network access is needed to visit providers. This is a private, curated production library, not a scraping service, stock marketplace or dataset.

## Start (Windows, macOS, Linux)

```sh
npm run assets
```

Open http://127.0.0.1:4178/ in Chrome. Keep the terminal open. Ctrl+C stops the local server. The default port is 4178 (the standalone studio can use ASSET_PORT, but the Chrome collector uses the default port). You don't need `npm install` for Asset Studio itself.

1. Enter a visual search term; open a provider using the search links.
2. Review the source page. Use its supported download controls for media you are entitled to use. For Pinterest, save a reference link and locate the rights-cleared original source separately. Do not automate Pinterest scraping or download unknown-rights material.
3. In Asset Studio, save a **Reference link** or choose **Approved media file**. For imports, provide the original URL, creator, licence, rights notes/evidence, and confirm you checked usage rights. The checkbox records your decision, not an automatic licence verification.
4. Select a downloaded file (up to 100 MB). The library stores it locally; SHA-256 prevents identical-file duplicates. It accepts JPG, PNG, WebP, GIF, MP4, WebM, MOV, WAV, MP3, OGG, FLAC, GLB, OBJ, BLEND, HDR and EXR. Extension/type classification is not a malware scan or deep format validation. Use only trusted files.
5. Filter the library by title, creator, tag or licence. Images and browser-supported audio/video have previews; other file types are catalogue entries. Video seeking and large video imports are limited in this first version.

## Chrome collector (optional)

1. Open `chrome://extensions`, turn on Developer mode, select Load unpacked and choose `extensions/chrome-asset-collector`.
2. With Asset Studio running on the default port, open an authorized source page.
3. Click the extension and choose **Open reference form**. Title and URL are prefilled; review and save it yourself.
4. For licensed media, download from the original source using its supported controls and import the local file. The extension does not scrape pages or auto-download assets.

## Use an asset in a film

In Asset Studio select an existing film and click **Attach to film** on an approved entry. It copies the media into `films/NAME/media/` and writes `asset-credits.json` there separately from the existing Pexels credits. It displays the relative path, which you can use in `edit.json` (for video/audio/images) or import into your scene workflow. It does not automatically modify the edit timeline or convert 3D models. References cannot be attached.

## Storage & responsible use

`asset-library/` is local and gitignored; back it up separately. It contains a JSON catalogue and content-addressed media. The existing Pexels API commands remain optional and unchanged. Don't publish the catalogue or third-party files without appropriate permission; don't collect media in bulk. The server binds to loopback, requires same-origin mutation requests, has no accounts, and is intended for one trusted local user. Do not expose it on a public network.

Provider search links are normal browser navigations; providers may change their URLs or require their own account. No automated downloading or licence determination is promised. Use a human review for historical accuracy, provenance and publication rights.

## Optional technical investigation

See [REA integration](../integrations/rea/README.md). It can help your coding agent investigate authorized animation and visualization implementations; it is separate from asset collection.

## Test

```sh
npm run test:assets
```

The tests use temporary folders and synthetic files, and require no Internet or third-party media. For the original renderer use `npm install`, `npm run doctor`, then `npm run demo`.
