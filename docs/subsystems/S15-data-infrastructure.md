# S15 Data infrastructure

## 1. Purpose and boundary

S15 decides where `data_link/` is and how a machine comes to have it, in each of the three forms it takes: the devdata link to the NAS and the scripts that make it, a real directory filled from the Google Drive bundles, and the link to the CI fixture `fixtures/data` on the runner; with them, the guard that stops a writer when `data_link/` is absent and passes any directory found there, link or not, and the two Vite pieces that let the test run and the dev server read through the link. It does not own what `data_link/` holds, which belongs to the subsystems that write each part (the golden vectors S1's, the slices and licence findings S3's, the content S6's, the demos S13's), and it does not decide what may leave the machine, which `data_link/LICENCES.md` decides (S3).

## 2. Code and data

| Path | Role |
|---|---|
| `data.toml` | devdata entry that names the data link |
| `data.drive.json` | Google Drive bundle ids and checksums |
| `fetch-data.ps1` | Reports and obtains slice data |
| `fixtures/` | The CI fixture, fixtures/data |
| `.gitignore` | Ignore rules of the repository root, including /data/ |
| `system/data.dir.ts` | Real path of data_link/ for the filesystem guard |
| `system/fs.plugin.ts` | Dev server plugin serving data_link/ across drives |
| `system/tools/data_dir.mjs` | Locates data_link/ and stops when it is absent |
| `system/tools/fixture.mjs` | Lists and refreshes the CI fixture against data_link/ |
| `system/tools/Connect-DataDirectory.ps1` | Makes data_link/ a link to the data directory |
| `system/backend/scripts/data_bundles.py` | Packs and fetches data_link/ through Google Drive |
| `system/backend/requirements-data.txt` | Requirements of the Drive fetch |
| `system/backend/tests/test_data_bundles.py` | Tests of the Drive bundles |
| `system/backend/tests/test_data_dir_guard.py` | Tests of the stop of every writer when data_link/ is absent |
| `system/tools/test/connect_data.test.mjs` | Tests of the link script |
| `system/tools/test/data_dir.test.mjs` | Tests of the data directory lookup |
| `system/tools/test/fixture.test.mjs` | Tests that the fixture equals its NAS copy |
| `system/tools/test/fs_plugin.test.mjs` | Tests of the dev server plugin |
| `system/tools/test/dev_server.test.mjs` | Tests of the dev server |
| `data_link/` | The project data, in one of three forms: the devdata link to the NAS copy, a directory filled from Google Drive, or the runner's link to `fixtures/data` (NAS) |

## 3. Interfaces

**Provides:**

- The `data_link/` link itself, through which every reader of the project's data reaches it, under the path each reader already names.
- `DATA_DIR` and `requireDataDir` in `system/tools/data_dir.mjs`, imported by S6 (`system/tools/harvest.mjs`).
- `dataDirectory()` in `system/data.dir.ts`, imported by S14 (`system/vitest.config.ts`) and S10 (`system/frontend/vite.config.ts`), and `crossDriveFs` in `system/fs.plugin.ts`, imported by S10 (`system/frontend/vite.config.ts`).
- `Connect-DataDirectory` and `Get-DataTarget` in `system/tools/Connect-DataDirectory.ps1`, dot-sourced by S16 (`start.ps1`) and by `fetch-data.ps1`.
- `fixtures/data`, which S16's workflow links in place of `data_link/` and S16's `render.yaml` names as the backend's data directory.
- The commands behind `npm run fixture:refresh`, `npm run data:fetch` and `npm run data:pack`, which S14's `system/package.json` declares.

**Consumes:**

- S2 (`system/backend/scripts/data_bundles.py` imports `DATA_DIR` and `TRACK_ROOT` from `app.settings`; `system/backend/tests/test_data_dir_guard.py` imports `app.settings` and exercises its `require_data_dir`).
- S3 (`system/backend/scripts/data_bundles.py` imports `gates_for` from `app.datasets.licences` and `system/backend/tests/test_data_bundles.py` its `Gates`; `fetch-data.ps1` runs `system/backend/scripts/fetch_images.py` and `system/backend/scripts/verify_bundle.py`; `system/backend/tests/test_data_dir_guard.py` runs `system/backend/scripts/make_placeholders.py`).
- S1, S3, S4, S5 and S13 (`system/backend/tests/test_data_dir_guard.py` reads the source of the thirteen writers under `system/backend/scripts/`, each owned by one of the five).
- S6 (`system/tools/test/data_dir.test.mjs` runs `system/tools/harvest.mjs` without `data_link/`).
- S10 (`system/tools/test/dev_server.test.mjs` starts the dev server from `system/frontend/vite.config.ts`).
- S14 (`fetch-data.ps1` dot-sources `system/tools/Resolve-Python.ps1`).

## 4. Current rules

1. `data_link/` takes one of three forms: the devdata link to the NAS (items 2 to 4), a real directory filled from Google Drive (items 9 and 16 to 18), or, on the CI runner and in the Pages build, a link to `fixtures/data` (item 5). Where it is a link, no data file lives in the checkout but the CI fixture, and every reader keeps its `data_link/` path and reaches the one copy through the link. `SGS_DATA_DIR` names another directory to the backend's `DATA_DIR` and to `system/tools/data_dir.mjs` alike. [D110] [D125] [D126] [D128] [`system/backend/app/settings.py`] [`system/tools/data_dir.mjs`]
2. `data.toml` declares the project as `scene-graph-studio` and one dataset entry, `data_link`: `path = "data_link"`, `source = "raw:scene-graph-studio"` and `fixture = "fixtures/data"`. The link's name ends in `_link` because devdata refuses a directory link named otherwise (`link-name`), and the source names the NAS folder at the top of the `raw` root, where it stands since `WekaExt/` left that root. D125 records the link on the author's machines as a directory junction to that NAS folder, which `devdata pull` makes from the source and the machine's roots file; §8 item 1 records a checkout where it is not. [D110] [D125] [D133] [`data.toml`]
3. `system/tools/Connect-DataDirectory.ps1` makes the same link on a machine without remotex: to `SGS_DATA_DIR` when it is set, otherwise to the source under the root that devdata's roots file names (`DEVDATA_ROOTS_FILE`, else `~/.config/devdata/roots.toml`), as a junction, or as a symbolic link for a `\\server\share` target. `start.ps1` calls it before any install, and `fetch-data.ps1` before any read. [D110] [D125] [`system/tools/Connect-DataDirectory.ps1`] [`start.ps1`] [`fetch-data.ps1`]
4. The script creates and never deletes or moves: a real `data_link/` directory, a link to another target, an unreachable target and an unconfigured location each return a sentence instead of a link. [D110] [`system/tools/Connect-DataDirectory.ps1`]
5. On the CI runner, and in the build of the Pages site, `data_link/` is a symbolic link to `fixtures/data`, made by `ln -s fixtures/data ../data_link` from `system/`. D126 replaced D125's `devdata pull --ci` with it, and the workflow installs no remotex and reads no `REMOTEX_READ_TOKEN`. [D126] [D127] [D133] [`.github/workflows/ci-cd.yml`]
6. The hosted backend reads `fixtures/data` with no link: `render.yaml` sets `SGS_DATA_DIR` to `../../fixtures/data`, relative to `system/backend`. [D127] [`render.yaml`]
7. A writer stops when `data_link/` is absent: each of the thirteen backend scripts that write under `DATA_DIR` calls `app.settings.require_data_dir()` before anything else, and the harvest calls `requireDataDir` from `system/tools/data_dir.mjs`. Both stop with a message naming `devdata pull` and create nothing, since a real directory where the link belongs is what devdata reports as `occupied`, and what a writer put there would reach no NAS. The guard tests only that a directory is there (`DATA_DIR.is_dir()` and `statSync(dir).isDirectory()`), so it passes any directory, link or not, including one that `npm run data:fetch` filled from Google Drive, and the writer then writes into it. [D125] [D128] [`system/backend/app/settings.py`] [`system/tools/data_dir.mjs`]
8. `system/backend/tests/test_data_dir_guard.py` lists the thirteen writers, requires each to call the guard, and refuses any script that names `DATA_DIR` and writes a file without being a listed writer or exempt. [D125] [D128] [`system/backend/tests/test_data_dir_guard.py`]
9. The one exempt writer is `system/backend/scripts/data_bundles.py`, D128's exception to D125's rule: its `fetch` creates `data_link/` as a real directory where it is absent, and refuses when `data_link/` is a symbolic link or a junction, so where the link exists it writes nothing. [D128] [`system/backend/scripts/data_bundles.py`] [`system/backend/tests/test_data_dir_guard.py`]
10. `system/tools/start.mjs` refuses to start when `data_link/LICENCES.md` does not resolve, and names `devdata pull` and `start.ps1` as the remedy. [D110] [D125] [`system/tools/start.mjs`]
11. Git carries no data but the fixture: `.gitignore` ignores `/data_link/`, and `/data/` for a checkout that still holds the link under its former name, both anchored to the root, and devdata's managed block adds `/data_link` and `/.devdata/`. [D109] [D123] [D133] [`.gitignore`]
12. `fixtures/data` is the CI fixture and the only project data git tracks: 127 files, 6.3 MB, what `npm run ci` reads, without the corpora, the two papers, the earlier recordings or the images of `vg150-sgb`, `psg` and `indoorvg`. Every file clears its row of `data_link/LICENCES.md`. [D125] [`data.toml`]
13. `system/tools/test/fixture.test.mjs` refuses a fixture file under `_raw/`, an image of those three slices, a `pre-D1nn` recording or a PDF, and requires each fixture file to equal its copy in `data_link/` byte for byte; it skips that comparison where `data_link/` resolves to the fixture itself, as on the runner. [D125] [`system/tools/test/fixture.test.mjs`]
14. `npm run fixture:refresh` copies the version in `data_link/` over each fixture file that differs, and never adds a file; a file the gate comes to need is copied in by hand. [D125] [`system/tools/fixture.mjs`]
15. `.gitattributes` unsets `text` under `fixtures/data`, since its bytes are compared and hashed. [D125] [`.gitattributes`]
16. Google Drive is a second route to `data_link/`: `npm run data:fetch` and `npm run data:pack` run `system/backend/scripts/data_bundles.py`, and `data.drive.json` names the Drive folder and each bundle's file id, size and SHA-256. CI does not use it. [D128] [`data.drive.json`] [`system/package.json`]
17. There are two bundles: `core`, the archive `scene-graph-studio-core.zip`, 135 files and 4898723 bytes, extracted into `data_link/`; and `industreal`, the file `all_rgb_videos.zip`, 4960644152 bytes, placed at `data_link/_raw/industreal/all_rgb_videos.zip`. [D128] [`data.drive.json`]
18. `fetch` needs `gdown==6.4.1` from `system/backend/requirements-data.txt`, which the labs and the test suite do not need. It rejects a bundle whose SHA-256 differs from the manifest with nothing placed, extracts an archive only after no member is found to resolve outside `data_link/`, and stops at a bundle with no `file_id`. [D128] [`system/backend/scripts/data_bundles.py`] [`system/backend/requirements-data.txt`]
19. `pack` builds the core archive from everything under `data_link/` except `_raw/`, every `.pdf`, and the images under the slice of each dataset whose `bundle_distribute` in `data_link/LICENCES.md` is not YES, and records the checksums in `data.drive.json`; the upload and the file ids are the maintainer's, by hand. [D128] [`system/backend/scripts/data_bundles.py`]
20. Vite's filesystem guard checks real paths, so `system/data.dir.ts` returns the link's real path, or the link's own path when it does not resolve, and `system/vitest.config.ts` and `system/frontend/vite.config.ts` add it to `server.fs.allow`. [D110] [D123] [`system/data.dir.ts`]
21. `crossDriveFs` in `system/fs.plugin.ts` is a development-only middleware, registered on Windows ahead of Vite's own, that serves a `/@fs/` file on another drive than the dev server's, inside the allow list and requested with no query, honouring byte ranges; every other request goes on to Vite. [D123] [`system/fs.plugin.ts`]
22. `fetch-data.ps1` downloads no corpus. It reports each dataset's state, fetches a cut slice's images from the source through `system/backend/scripts/fetch_images.py`, verifies unpacked images, and unpacks a slice bundle; the corpora are the author's, under `SGS_CORPUS_ROOT`, `data_link/_raw` by default. [D-08] [`fetch-data.ps1`]
23. The convention since D125 is that a tracked file names a data location by the entry path, by the root's name, as `raw:scene-graph-studio`, or by `SGS_CORPUS_ROOT`; after D125's rewrite, `devdata lint` reported zero findings on 2026-10-02. [D125] [VERIFICATION §35]
24. `npm run ci` accepts each of the three forms. The D110 records test of `system/frontend/src/content/test/registry.test.tsx` requires that `data_link/` is a link, as Node reports a junction and a symbolic link alike, or a directory; `fetch` leaves no marker in `data_link/`, so the test does not tell a directory filled from Drive from any other. [D110] [D128] [D131] [`system/frontend/src/content/test/registry.test.tsx`]

## 5. Verification

**Records:** VERIFICATION §33, VERIFICATION §35, VERIFICATION §37, VERIFICATION §40.

**`npm run ci` steps:** the gate's readers of `data_link/` are other subsystems' (1 harvest, 2 pytest, 4 vitest, 6 parity, 8 content and 11 frontend build among them), and all reach it through the link. S15's own tests run in 2 pytest, `system/backend/tests/test_data_bundles.py` and `system/backend/tests/test_data_dir_guard.py`, and in 4 vitest's `tools` project, `system/tools/test/data_dir.test.mjs`, `system/tools/test/fixture.test.mjs`, `system/tools/test/fs_plugin.test.mjs`, `system/tools/test/dev_server.test.mjs` and `system/tools/test/connect_data.test.mjs`, the last under `pwsh` and skipped where `pwsh` is absent.

**Outside `ci`:** none of `test:e2e`, `check:offline`, `check:perf` and `check:pins` is specific to S15. `check:offline` seeds its scratch data directory from `data_link/`, and `node tools/fixture.mjs`, run from `system/`, lists every fixture file that differs from `data_link/` and exits 1 on any.

**What the records measure.** §33 is D123's dev server: before it, the clip's `/@fs/` URL answered with `index.html` and status 200; after it, both clips and the twelve photographs of M0's study page loaded under `npm start`. §35 is D125's migration: the NAS folder renamed with its 289 files and bytes unchanged, `devdata lint` from 54 findings to 0, a writer run without `data_link/` stopping and creating nothing, the gate green against the NAS and against `fixtures/data` alone, and the fixture's 127 files equal to the NAS's. §37 is D131's three forms: on a `data_link/` that `npm run data:fetch` filled with the core bundle's 135 files, the gate failed at step 4 on the D110 records test before the change and passed all eleven steps after it, with the fixture's 127 files equal to the bundle's copies; on a junction to `fixtures/data` it passed too.

## 6. Traps

- A bare `data` pattern in a parent `.gitignore` swallows a whole tree, and git will not descend into an ignored directory, so negations inside it never fire; this `.gitignore` anchors its rule as `/data/` for that reason. Its write-up is §19.2 of course-lab's KNOWLEDGE_BASE.md, outside this repository. [D87] [D109] [`2026-09-19-relocation-design.md`]
- Vite checks real paths, and Vite 8.3.0's `/@fs/` reads only its own drive and answers a file on another with `index.html` and status 200, so a clip or a photograph from `data_link/` failed under `npm start` with nothing in the terminal saying why, while the build showed it. [D110] [D123] [`system/tools/test/dev_server.test.mjs`]
- `data_link/` is not always the devdata link. It takes one of three recorded forms: the link to the NAS, which `devdata pull`, `start.ps1` and `fetch-data.ps1` make; a real directory that `npm run data:fetch` fills from Google Drive, with the `core` bundle unless `--bundle` names another; and, on the CI runner and in the Pages build, a link to `fixtures/data`. Git tracks no data but that fixture, and §8 item 1 records the form observed in the author's checkout on 2026-10-08. [D110] [D125] [D126] [D127] [D128] [`system/package.json`] [`system/backend/scripts/data_bundles.py`]
- A fresh clone has no `data_link/` until `devdata pull`, `start.ps1`, `fetch-data.ps1` or `npm run data:fetch` makes it. [D125] [D128] [`CLAUDE.md`]
- The NAS folder is replicated by Synology, so every gate run's harvest writes `data_link/content/` into a replicated folder. [D123]
- The one shared copy behind the devdata link, which a branch changes for every branch at once, and the hazard of `rm -rf data_link/` in Git Bash are cross-cutting and stated on the map. [D110] [D111] [`docs/subsystems/README.md`]

## 7. History

**Binding decisions:** D-08, D-24.

**Specs and plans:** `2026-10-02-devdata-migration.md`.

| Deviation | Effect | Role |
|---|---|---|
| D37 | `/api/health` advertised a model this machine cannot run | secondary |
| D80 | every Python step now names its interpreter: the `py12` environment | secondary |
| D108 | the data git does not carry moves through the NAS, by `sync-data.ps1` | primary |
| D109 | all of `data/` on the NAS, and none of it in git | primary |
| D110 | `data/` a link to the NAS, and no data file in the checkout | primary |
| D111 | M5's playgrounds, T1 and T2 | secondary |
| D115 | The expert prompt carries the criteria and asks for labelled analyses; D-V is recorded again | secondary |
| D123 | the dev server serves data/ across drives, F2 draws its edges, and devdata declares data/ | primary |
| D124 | D-V names each hand, and is recorded again on the A6000 | secondary |
| D125 | the track's data follows remotex devdata: moved, guarded, fixtured, and named by root | primary |
| D126 | the repository stands alone, with its own workflow and launch configuration | secondary |
| D128 | data shared through Google Drive with `gdown`, beside the devdata link | primary |
| D131 | the gate accepts a `data/` filled from Google Drive | primary |
| D133 | the data link moves with its NAS folder and is renamed `data_link` | primary |

## 8. Open items

1. Observed in the author's checkout on 2026-10-08 and recorded nowhere: there `data_link/` is a directory junction to the checkout's own `fixtures/data`, not to the NAS folder `data.toml` names. Every read in it sees the fixture's 127 files only, the gate's harvest writes into tracked files of the fixture, and `system/tools/test/fixture.test.mjs` skips its comparison with the NAS. [D110] [D125] [`data.toml`] [`system/tools/test/fixture.test.mjs`]
2. PRD §5 lists "Hosting full dataset corpora" among the non-goals, and D-24 annotates §5 for cloud deployment only. D128's `industreal` bundle on Google Drive is `all_rgb_videos.zip`, 4960644152 bytes, kept under `_raw/`, where `system/backend/scripts/data_bundles.py` places the unmodified source corpora. Whether that bundle is the hosting §5 rules out is the author's to rule; no record answers it. [PRD §5] [D128] [D-24] [`system/backend/scripts/data_bundles.py`]
3. `README.md` gives the Drive folder's URL, and no record states who can read the folder. This belongs with F5's unresolved question of the audience the named licences cover. [D128] [D-24] [`README.md`]
4. `data.toml`'s comment says that `devdata pull --ci` links the fixture on the runner, which no longer describes the runner. [D126] [`data.toml`]
5. D125 left for the author the devdata spec's steps 5 and 6 of its §10.1: once a second machine passes with `git pull`, `devdata pull` and the tests, `system/tools/Connect-DataDirectory.ps1`, the link step of `fetch-data.ps1`, `SGS_DATA_DIR` and `SGS_CORPUS_ROOT` retire. The secret it asked for, `REMOTEX_READ_TOKEN`, is no longer read since D126. [D125] [D126] [`2026-10-02-devdata-migration.md`]
6. The devdata plan's Task 3 states that a test whose input the fixture omits is skipped under `CI=true` and fails outside it. No tracked test reads `CI`: the backend tests skip on the absence of their input whatever the environment, as `system/backend/tests/test_slices.py` does, and `system/tools/test/fixture.test.mjs` skips where `data_link/` resolves to the fixture. [`2026-10-02-devdata-migration.md`] [`system/backend/tests/test_slices.py`] [`system/tools/test/fixture.test.mjs`]
7. D-08's table marks the slices' annotations and manifests and the placeholder slice as committed; since D109 nothing under `data_link/` is tracked, and D-08 carries no note of it. [D-08] [D109]
8. `.gitignore`'s comment says that WekaExt's root `.gitignore` has no rule over this tree; since D-24 the repository stands alone and has no such parent. [D-24] [`.gitignore`]
9. Tracked lines still name folders on a machine, against D125's convention: `DEVIATIONS.md:5469` names the NAS's folder on a drive, `DEVIATIONS.md:5431` a file path on a drive, and `docs/superpowers/plans/2026-09-26-playgrounds-m1.md:99` a corpus path under a drive. D125 records `devdata lint` at zero findings on 2026-10-02, and no record reconciles these lines with that result. The paths are not repeated here, so this page adds none. [D125] [VERIFICATION §35] [`DEVIATIONS.md`] [`docs/superpowers/plans/2026-09-26-playgrounds-m1.md`]
