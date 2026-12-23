# rigvet.github.io

The website of [Rigvet](https://github.com/rigvet/rigvet), published at **https://rigvet.github.io/**: the homepage
with download links for the latest release, plus the **Rigvet web app** that runs in the browser.

Static and dependency-free. The page is generated, not hand-edited: download links, version, file sizes and SHA-256
hashes come from the latest **published** release of [rigvet/rigvet](https://github.com/rigvet/rigvet/releases).

## Layout

- `site/index.template.html`: the page, with `{{PLACEHOLDERS}}` and `<!-- if:flag -->…<!-- else:flag -->…<!-- end:flag -->`
  blocks for release data.
- `site/build.py`: fills the template from a release of rigvet/rigvet (Python 3 standard library only) and writes the
  finished site to `_site/`. It bakes in the version, date, download links, file sizes and SHA-256 hashes, so the
  published page makes no API calls.
- `site/styles.css`, `site/favicon.svg`: copied as-is. The favicon has the same geometry as the app icon
  (`packaging/icon/make_icon.py` and the `Logo` drawing in `src/Rigvet.App/Assets/Icons.axaml` in rigvet/rigvet);
  change them together.
- `site/web/`: redirects only. The old web tools (`web/speedtest/`, `web/browser-info/`) were replaced by the web app;
  their URLs forward to the matching web app page so old links and bookmarks keep working. CI checks the redirects.
- `site/app/`: the **Rigvet web app** at https://rigvet.github.io/app/, an installable PWA (Chrome, Edge, Safari, Android,
  iOS) with as much of the desktop app as a browser allows: device check, diagnostics, network tools, storage benchmark
  (OPFS) and image checksum, OS and web-feature info, a developer toolbox, device tests and JSON/HTML export. Plain ES
  modules, no build step, no third-party libraries or CDNs: `index.html` (shell, sidebar, the install box at the top left
  and the top bar with the language and theme toggles), `js/app.js` (hash router; pages are created on open and released
  on leave), `js/i18n.js` (English, German, Russian and dark/light, switched live like the desktop app's top bar; the
  default follows the browser's language and the system theme, the choice is saved in localStorage),
  `js/locales/{de,ru}.js` (dictionaries keyed by the English text; plurals use `Intl.PluralRules`), `js/routes.js` (the page list), `js/probes.js` (what the browser
  can read), `js/pages/*.js`, `js/workers/*.js` (CPU and storage benchmarks, streaming SHA-256), `sw.js` (offline;
  same-origin network-first, never touches cross-origin requests) and `manifest.webmanifest`. Icons in `app/icons/`
  come from `tools/make_app_icons.py` (Pillow, same geometry as the favicon). When adding a file, add it to `SHELL`
  in `sw.js` and bump `VERSION`; CI fails if a precached file is missing.
- `tests/fixtures/`: a recorded release and `SHA256SUMS`, for building the page offline in CI.

## Rules

- Same look as the app: neutral greys, red as the only accent, 2 px corners, flat sections separated by thin horizontal
  rules (no card boxes), a short red rule under titles.
- The web app sends nothing until the user presses a button, and loads no third-party code.
- Every visible string goes through `t()` / `tn()` in `js/i18n.js` and has a German and a Russian entry in
  `js/locales/`. Use the desktop app's terms (`Strings.de.resx`, `Strings.ru.resx` in rigvet/rigvet); technical names
  (SMART, NVMe, USB, WebGPU, …) stay untranslated. Russian translates units (МБ, МБ/с, мс), German keeps the symbols.
  Layouts must take German and Russian text 20–35 % longer than English.
- The web app says honestly what a browser can't see (drive health, battery wear, serial numbers, temperatures) and
  points to the Windows app; it never pretends to have the data.
  Every network request is listed in the app's [PRIVACY.md](https://github.com/rigvet/rigvet/blob/main/PRIVACY.md).

## Deployment

`.github/workflows/pages.yml` builds and deploys to GitHub Pages (Settings → Pages → Source: **GitHub Actions**). It
runs on every push to `main`, daily, on demand (Actions → Pages → Run workflow, optionally for a specific tag), and
when rigvet/rigvet's `site.yml` asks for it after a release is published, edited or deleted. That needs the secret
`SITE_DISPATCH_TOKEN` in rigvet/rigvet: a fine-grained token with "Actions: read and write" on this repository only.
With no published release the page still deploys and says so.

## Preview locally

```sh
python site/build.py --out _site                 # latest published release of rigvet/rigvet (GitHub API)
python site/build.py --out _site --tag v0.4.0    # a specific published release
python site/build.py --out _site --no-release    # the "no release yet" page
python site/build.py --out _site --release-json tests/fixtures/release.json --sums-file tests/fixtures/SHA256SUMS   # offline
python -m http.server -d _site                   # then open http://localhost:8000
```

## Web app as an installed app or store package

The web app installs from the browser (box at the top left of every page). To ship it through app stores, point
[PWABuilder](https://www.pwabuilder.com/) at `https://rigvet.github.io/app/`: it reads the manifest and service worker
and generates an MSIX (Microsoft Store), an Android package (Play Store, via a Trusted Web Activity; needs
`/.well-known/assetlinks.json` on the site) and an iOS/macOS project. Nothing in the app has to change for that.
