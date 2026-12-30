# Portfolio site

Hakim Gtat's personal portfolio and project hub. Live at https://applai.kimo-g.workers.dev, repo https://github.com/HakimGtat/portfolio (public). Headline: "I automate the boring parts." Audience and voice rules live in `PRODUCT.md`; read it before changing copy.

## Commands

- `npm run dev`: dev server on http://localhost:4321
- `npm run check`: type check (`astro check`); keep it at 0 errors
- `npm run build`: production build to `dist/`; fails on purpose if a walkthrough is unreviewed or its line ranges don't exist
- `npm run explain <slug>`: draft a walkthrough with the Claude API (needs `ANTHROPIC_API_KEY` in `.env`)

## Layout

- `src/pages/index.astro`, `src/pages/projects/[slug].astro`, `src/pages/404.astro`: the design on this branch: a punched sheet of metal, after Hakim's time on a CNC turret punch press. `src/punch/` has the punched letters (`letters.ts`, `PunchText.astro`), the hero's punch job (`Press.astro`) and the rule for which projects keep their blue film (`film.ts`). Shared parts are in `src/alt/` (`SiteHeader.astro`, `CopyEmail.astro`, `AltLayout.astro`, `alt.css`, `Icon.astro`). Fonts are self-hosted through `@fontsource-variable`.
- `src/pages/notebook/`: the original "engineering notebook" design, kept as a backup and marked noindex. Uses `src/layouts/BaseLayout.astro`, `src/components/`, `src/styles/global.css`. Don't delete it.
- Branch `backup-notebook`: older layout with the notebook at `/` and the current design at `/alt`.
- `src/content/projects/*.mdx`: one hand-written file per project (role, stack, results, key files, pinned `repo` + `commit`).
- `src/content/explanations/*.json`: one walkthrough per project, same slug. `reviewed: false` blocks production builds.
- `src/lib/`: `excerpt.ts` (code previews on the home page), `source.ts` (reads code from GitHub at a pinned commit), `validate.ts` (line-range checks), `project.ts` (loads and highlights), `notes.ts` (formats notes, `[[glossary]]` terms from `src/data/glossary.ts`).
- `src/components/explorer/ProjectExplorer.tsx`: the shared "Explain this" code viewer (React island), styled per design via CSS variables.
- `src/data/site.ts`: name, email, links, description, certifications. `public/resume.pdf` makes the resume links appear.

## Rules

- List only projects a visitor can open: the code is public on GitHub, or there's a `demoUrl` that works without it. Until then keep `status: draft`, which leaves the project out of production builds.
- Hakim's wording rule (2026-12-29): project pages don't mention Claude or Claude Code as the way a project was built. Say what it does, how it works and what Hakim is learning from it. Don't claim the code was hand-written either.
- Never invent facts: results and numbers come only from Hakim's resume or what he says. Label demo data as sample data. `career-ops` is someone else's open-source project; never present it as his.
- Walkthrough line ranges point at a pinned commit. When code shown in a walkthrough changes, bump the project's `commit`, update the explanation's `commit` and ranges (or re-run `npm run explain`), and have Hakim re-review.
- Ask before every commit and before every push. Pushing to `main` deploys the live site.
- On this branch the look comes from the material: bare metal, blue protective film, dark holes in light theme and lit holes in dark theme, one orange for actions, Sofia Sans. Bounce easing and Geist are user-approved; their detector ignores are in `.impeccable/config.json`.
- Design work uses the project skills in `.claude/skills/` (impeccable, design-taste-frontend, web-design-guidelines). Critique snapshots are in `.impeccable/critique/`.

## Demos

`public/demos/<slug>/` holds a finished app served as it is. `care-planner` is the demo build with made-up people; the real app's repository stays private.

## Deploy

Cloudflare Workers Builds deploys `main` automatically. `wrangler.jsonc` uploads `dist/` as static assets; its `name` must match the Worker (`applai`). Node 24 is pinned in `.node-version`. No Cloudflare adapter: the site is fully static.

## Adding a project

1. Push the code to GitHub (public).
2. Add `src/content/projects/<slug>.mdx` with `repo: HakimGtat/<repo>`, a full `commit` SHA, role, stack, results and 2–5 key files.
3. Set `status: live`. The home page picks it up by itself, in `order`.
4. Optional: `npm run explain <slug>`, review and fix the draft, set `"reviewed": true`. Without a walkthrough the page still shows the write-up and the code.

## Still open

- Custom domain: none yet. `site` in `astro.config.mjs` is the workers.dev address; change it there if the address changes.
- Taken off the site because their code isn't public: Markov prefetcher, LiDAR scanner, network servers, Breezy, image decompressor. Their text is in git history (`d7f28cb`, `src/pages/index.astro`). ApplAi is on the resume; Hakim said not to list it yet.
