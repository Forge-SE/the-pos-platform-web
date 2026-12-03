# POS Platform Frontend

Frontend built with TanStack Router, React, TypeScript, Tailwind CSS, Base UI,
and shadcn/ui.

## Routing

Routes are declared programmatically in `src/route-tree.tsx`. Route-level page
components live in `src/pages`; feature UI and business logic stay in
`src/features`. Add a page component first, then register its path and metadata
in the route tree.

## UI primitives

The initial component layer lives in `src/components/ui` and includes buttons,
inputs, input groups, OTP input, comboboxes, selects, textareas, avatars, form
fields, checkboxes, radio groups, switches, badges, separators, and skeletons.

Import components directly or from the component barrel:

```tsx
import { Button, Input } from "@/components/ui"
```

## Development

Use Node.js 24, then install and validate the project:

```bash
npm ci
npm run validate
```

Production builds include a web app manifest and an auto-updating service
worker. PWA caching is disabled during local development; use `npm run build`
followed by `npm run preview` to test installation and offline app-shell loading.

See [docs/infrastructure.md](docs/infrastructure.md) for CI, environment,
container, and repository setup.

## Inventory models

Each restaurant tracks stock one of three ways, chosen in Settings → Inventory
(owners and managers with `INVENTORY_MANAGE`) or in the Stock step of owner
onboarding: count stock every shift (`SHIFT_COUNT`), track stock with meal
recipes (`ORDER_LINKED`, the default for existing restaurants), or off.

With shift stock-take on, the Shift desk shows each stock item when opening a
shift, prefilled with what was carried forward; only changed lines are sent.
Closing needs a count for every item (entered blind, with no expected
quantities shown) and is sent with the cash count in one `closeShift` call.
Inventory → Shift usage shows usage per day and per shift from those counts.
The server rules, including what happens to open reservations on a switch, are
documented in the API's README under "Inventory models and shift stock-take".

## Releases and versioning

Versions follow [semantic versioning](https://semver.org/) (`vX.Y.Z`) and are
the roadmap's milestones: each one is listed in [CHANGELOG.md](CHANGELOG.md)
and on the GitHub Releases page, grouped into Features, Fixes, Performance and
Other changes. The running version is shown at the bottom of the profile menu (and the mobile profile sheet).

**Every production deploy is a release.** Production deploys from `main`
(`develop` → `main` pull request). On each push to `main`, the
[Release workflow](.github/workflows/release.yml) runs
[`scripts/release.mjs`](scripts/release.mjs), which reads the commits since the
last `v*` tag and bumps the version:

| Commits since the last release                        | Bump before 1.0.0 | Bump from 1.0.0 |
| ----------------------------------------------------- | ----------------- | --------------- |
| a breaking change (`feat!:` or `BREAKING CHANGE:`)    | minor             | major           |
| at least one `feat:`                                  | minor             | minor           |
| anything else (`fix:`, `perf:`, `chore:`, plain text) | patch             | patch           |

It then commits `chore(release): vX.Y.Z` (package.json, package-lock.json and
CHANGELOG.md) to `main`, pushes an annotated tag with the notes, creates the
GitHub Release, and merges the release back into `develop`. It uses only the
built-in `GITHUB_TOKEN`. Pushes made with that token start no workflows, so the
release commit does not trigger another release; the host redeploys it so the
running build reports the new version. A re-run with nothing new since the last
tag releases nothing, and finishes a release whose tag was pushed but whose
GitHub Release was not. `develop` never releases.

Before the first tag exists, `release.config.json` gives the starting point:
version `0.1.0` at the `main` commit that was in production when automated
releases began.

**Writing commits for the changelog.** Use Conventional Commits:
`feat(scope): …` for features, `fix(scope): …` for fixes. The text after the
colon becomes the changelog line, so write it for the people reading the
roadmap. Mark a breaking change with `!` (`feat(orders)!: require an open shift`)
or a `BREAKING CHANGE: <what changes for users>` footer in the commit body;
that footer text is what the release notes show.

**Manual release.** In GitHub, open Actions → Release → Run workflow on `main`.
Choose a minimum bump (`patch`, `minor`, `major`), or type an exact version
such as `1.0.0` (that is how 1.0.0 is cut). Preview the next release locally
without changing anything:

```sh
git fetch origin --tags
node scripts/release.mjs --dry-run --head origin/develop
```
