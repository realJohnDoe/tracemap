# Contributing

Thanks for helping with Trace Map. This page is for people working on the code; for using the app and the CLI see the [README](./README.md).

## Design docs

Read [GLOSSARY.md](./GLOSSARY.md) and the ADRs in [docs/adr/](./docs/adr/) before changing behaviour, and use the glossary's terms in code, issues and CLI flags. Trace Map is a web app plus a CLI (`npx @realjohndoe/tracemap`) that agents use to add trace maps to pull requests, both sharing one renderer.

## Layout

A pnpm workspace monorepo (see [ADR-0001](./docs/adr/0001-workspaces-with-shared-core-and-cli-only-on-npm.md) and [ADR-0014](./docs/adr/0014-pnpm-replaces-npm-for-development.md)), built with [Vite+](https://viteplus.dev), React, TypeScript and Tailwind CSS v4:

- `packages/core`: private `@tracemap/core`. Parsing, tree layout and SVG rendering, with no DOM dependency. Its public interface is the trace map spec type and `renderTraceMap`, which takes a trace map spec and returns SVG; it is tested against golden SVG fixtures in `packages/core/test/fixtures/`.
- `packages/cli`: the `tracemap` command, published to npm as `@realjohndoe/tracemap` with core bundled in (`pnpm --filter @realjohndoe/tracemap run build` bundles it into `dist/`). Its tests run that bundle (`pretest` builds it), and CI also installs the packed tarball outside the workspace. `packages/cli/bin/tracemap.js` still runs the TypeScript sources for development.
- `apps/web`: the React web app. Browser-only helpers (SVG/PNG export, clipboard) live here.
- `skills/`: agent skills, see [PR skill](#pr-skill).

## Commands

Run from the repo root:

```sh
pnpm install
pnpm run dev        # web app dev server (vp dev)
pnpm run fmt        # format (vp fmt); fmt:check verifies without writing
pnpm run lint       # vp lint
pnpm run typecheck  # tsc in every workspace
pnpm test           # golden-SVG tests (vp test)
pnpm run build      # production build into apps/web/dist/
pnpm run check      # everything CI's build job runs: fmt:check, typecheck, lint, test, build
```

After an intended rendering change, regenerate the golden SVGs with `UPDATE_GOLDEN=1 pnpm test` and review the diff.

After `pnpm install`, run the workspace CLI from the repo root with `pnpm exec tracemap`. The agent skills use the published `npx --yes @realjohndoe/tracemap@1` instead (the major is pinned; move it when a breaking release ships). Tests and local development stay on the workspace code. To change the CLI and then use the change in a skill, release the CLI change first and update the skill in a follow-up PR.

## PR skill

Two agent skills add trace maps to pull request descriptions (ADR-0007, ADR-0008). `skills/tracemap-images/` decides whether images help, writes the traces, renders them with the published CLI and writes the images and their description into a directory it is given; it knows nothing about pull requests and can be used directly for docs, ADRs, tutorials and issues. `skills/tracemap-pr/` calls it, defines which files it must hand back, and gets them into the PR. Both are linked into `.claude/skills/` so Claude Code sessions in this repo find them, and `skills/` is also the `tracemap` plugin listed in the repo's plugin marketplace (`.claude-plugin/marketplace.json`, ADR-0013). The plugin has no version, so it ships every merge to `main`; check it with `claude plugin validate .` after changing either manifest. Reference bundled files as `${CLAUDE_SKILL_DIR}/…` in a skill, never by a repo path, because installed plugins live outside the user's repo. The PR skill uploads images with `gh` 2.99+ (installing the latest release into `~/.local/bin` if needed). Where uploads are blocked, as in Claude Code cloud sessions, it commits them to a `tracemap-assets` branch instead and links them by commit (ADR-0007).

## Deployment

Pushing to `main` runs `.github/workflows/ci.yml`, which builds the app and, through the shared Pages workflow, publishes `apps/web/dist/` to GitHub Pages. A PR labelled `preview` gets a preview under `pr-preview/pr-<N>/`.
One-time setup: in the repo, go to **Settings → Pages** and set **Source** to **GitHub Actions**.

The build uses a relative `base` (`./`), so it works under `/tracemap/` without further configuration.
