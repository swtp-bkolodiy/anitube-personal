# AniTube Personal

Private Android helper for [anitube.in.ua](https://anitube.in.ua/): track ongoing titles, get notified when episode counts increase, watch in an in-app WebView, and see simple recommendations from “СХОЖЕ АНІМЕ”.

Not for Play Store. Sideload only.

## Features

- Ongoing list with NEW badge
- Add by AniTube URL or site search
- Pull-to-refresh + startup update check
- Local notifications on new episodes
- Best-effort background fetch
- Watch via WebView (site player)
- History + For You recommendations

## Run (Expo Go / dev)

```bash
npm install
npm start
```

Then press `a` for Android emulator/device, or scan the QR code with Expo Go.

## Personal APK

Project lives at `C:\at` (short path helps Windows native builds).

```bat
scripts\build-apk.bat
```

Output:
- `android\app\build\outputs\apk\release\app-release.apk`
- `anitube-personal-release.apk` (copy in project root)

Install on your phone (enable install from unknown sources).

Or with EAS:

```bash
npx eas-cli build --platform android --profile preview
```

## Catalog + LLM wiki

Full AniTube listing dump for recommendations (Переглядаю / Переглянуто) and an LLM-readable wiki:

```bash
npm run catalog:crawl          # full /anime/ crawl (~350 pages)
npm run catalog:resume         # resume after interrupt
```

Outputs:
- `data/catalog.jsonl` / `assets/catalog.jsonl` — app import
- `data/wiki/` — Markdown facets (`_index.md`, `by-category/`, `by-translation/`, `by-status/`)

In the app: **Акаунт → Оновити каталог** (incremental page sync) and **Експорт wiki** (writes Markdown under the app documents dir). **Для вас** scores the catalog against watching/completed taste; «Схоже аніме» remains an optional boost.

## Notes

- Metadata only is fetched for tracking; playback stays on AniTube pages.
- Background updates depend on Android battery optimizations — pull-to-refresh is the reliable path.
