# rigvet.github.io

The website of [Rigvet](https://github.com/rigvet/rigvet), published at **https://rigvet.github.io/**: the homepage
with download links for the latest release, plus the **Rigvet web tools** (speed test & diagnostics, PDF & formatting)
that run in the browser.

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
- `site/web/`: the **Rigvet web tools**, plain HTML pages copied as-is: `web/speedtest/` (speed test, connection info,
  DNS over HTTPS, network commands) and `web/pdf-tools/` (PDF merge/split and text/format tools, ported from
  OneTabTools). Shared controls are in `web/web.css`; third-party libraries are vendored in `web/vendor/` (versions and
  SHA-256 in its README, checked by CI; no CDNs). The sidebar markup is repeated in `index.template.html` and both
  pages: change all three together.
- `tests/fixtures/`: a recorded release and `SHA256SUMS`, for building the page offline in CI.

## Rules

- Same look as the app: neutral greys, red as the only accent, 2 px corners, flat sections separated by thin horizontal
  rules (no card boxes), a short red rule under titles.
- The web tools send nothing until the user presses a button, and load libraries only from `site/web/vendor/`.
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
