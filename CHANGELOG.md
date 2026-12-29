# Changelog

All dates are UTC. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the versioning follows [SemVer](https://semver.org/).

## [5.4.0] - 2026-12-29

### Added

- "Load more" button after the first 1,000 search results.
- Full extension name in the options page heading and toolbar button title.

### Changed

- Search results load in batches of 50 inside a scrollable panel, so the options page no longer grows with every match.
- Moved Import history and Your data above Search history.

### Release

- Submitted to AMO as a listed add-on on 2026-12-29.

## [5.3.3] - 2026-12-22

### Fixed

- Watched badge uses sentence case (`Visto` / `Watched`) to match YouTube's `Nuevo` / `New` badge.

### Release

- Approved and published on AMO on 2026-12-22.

## [5.3.2] - 2026-12-22

First stable release with the new badge handling.

### Added

- Setting to keep YouTube's NEW badge on watched videos, stacked below the watched badge.

### Changed

- The watched badge matches YouTube's thumbnail badge size and shape while keeping its dark color.

### Removed

- Unused `webRequest` permission, its dead listener and the player-progress setting.

### Release

- Approved and published on AMO on 2026-12-22.

## [5.3.1] - 2026-10-27

First stable release of the options page overhaul.

### Added

- English and Spanish localization for the extension name, description, options page, status messages, dates and the watched badge. Firefox follows its own language setting.

### Fixed

- Center the switch thumb inside its track. The thumb was flush with the top edge because its margin collapsed.

### Changed

- Refreshed the options page with clearer sections and labels, accessible switches, compact search results and a proper reset confirmation.
- Replaced Bootstrap with a small custom stylesheet and Font Awesome with inline Lucide SVGs.
- Watch dates use the browser locale instead of a fixed `YYYY.MM.DD` format.

### Removed

- Bootstrap stylesheet (about 232 KB).
- Font Awesome stylesheet and font files (about 390 KB).
- Moment.js (about 59 KB); dates now use `Intl.DateTimeFormat`.
- download.js (about 3.5 KB); exports now use a Blob and a temporary link.

### Release

- Approved and published on AMO on 2026-10-27.

## [5.3.0.2] - 2026-10-27

Second beta of the options page overhaul. Not listed on AMO.

### Added

- English and Spanish localization for the extension name, description, options page, status messages, dates and the watched badge. Firefox follows its own language setting.

### Fixed

- Center the switch thumb inside its track. The thumb was flush with the top edge because its margin collapsed.

### Changed

- The watched badge now reads `WATCHED` or `VISTO` according to the browser language.
- Watch dates use the browser locale instead of a fixed `YYYY.MM.DD` format.

## [5.3.0.1] - 2026-10-27

First beta of the options page overhaul. Not listed on AMO; it was uploaded for signing, then removed.

### Changed

- Replaced the Bootstrap stylesheet with a small custom `content/options.css`.
- Refreshed the options page: clearer section order and labels, accessible switches, compact search results, and a proper reset confirmation.
- Options page icons are now inline Lucide SVGs instead of Font Awesome, so the UI no longer downloads an icon font.

### Removed

- Bootstrap stylesheet (about 232 KB).
- Font Awesome stylesheet and font files (about 390 KB).
- Moment.js (about 59 KB); dates now use `Intl.DateTimeFormat`.
- download.js (about 3.5 KB); exports now use a Blob and a temporary link.

## [5.2.1] - 2026-10-24

### Changed

- New orange icon (film strip and play button) to distinguish the fork from the original Watchmarker. Added 32, 64 and 128 px variants.
- No functional changes.

### Release

- Submitted to AMO as a listed add-on on 2026-10-24 (version ID 6617236). Approved and published on 2026-10-27.

## [5.2.0] - 2026-10-24

First stable release of this fork. Based on Watchmarker 5.1.0.

### Added

- Shorts selector (`a.reel-item-endpoint[href*="watch?v="]`).
- `test/check.js` self-check: validates the manifest, referenced files, the `idb.js` load order and JavaScript syntax.
- `data_collection_permissions: { "required": ["none"] }`, required for new extensions on AMO.
- Documentation for privacy, permissions, third-party libraries and AMO publishing.

### Fixed

- The extension did not start in Firefox: the manifest used `service_worker` and `background.js` called `importScripts` in an event page.
- `idb.js`, jQuery, Moment, Bootstrap, FontAwesome and download.js were missing, although the options page and the background referenced them.
- The background could lose events on wake-up because listeners were registered after several `await`s. They are now registered synchronously and data is opened lazily.
- The options page left its ports dead when Firefox suspended the background; it now reconnects and reports an error if a request is interrupted.
- The content script did not retry a lost lookup; it now retries after 1 second. The retry checks `lastError` in a Firefox-compatible way (`null` on successful responses); before, success was mistaken for an error and nothing was marked.
- The synchronization alarm was recreated on every start, resetting the 60-minute period; it is now created only if missing.
- The search button stayed disabled if a query was interrupted; it is now re-enabled.
- The `fetch` wrapper rebuilt the response and lost `url`, `type` and headers; it now returns a clone of the original response.
- `tabs.onUpdated` checks that `objTab.url` exists before using it.

### Changed

- Public name: **Watchmarker Redo for YouTube**.
- Firefox MV3-only manifest (`background.scripts`), with `strict_min_version` 128.0 and its own identifier.
- Removed `webRequestBlocking`, which was unused.
- README and project documentation rewritten in English.

### Release

- Submitted to AMO as a listed add-on on 2026-10-24 (add-on ID 3106729, version ID 6617202). Superseded by 5.2.1.

### Known limitations

- Deleting from YouTube history is still incomplete in some cases (#170, #176).
- A corrupted IndexedDB database requires exporting, resetting and importing (#120).
- Some progress responses store the video URL as the title when YouTube does not provide the title in that response.
- This manifest does not support Chrome.
