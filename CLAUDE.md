# Portfolio site

Hakim Gtat's personal portfolio and project hub. Live at https://applai.kimo-g.workers.dev, repo https://github.com/HakimGtat/portfolio (public). Headline: "I automate the boring parts." Audience and voice rules live in `PRODUCT.md`; read it before changing copy.

## Commands

- `npm run dev`: dev server on http://localhost:4321
- `npm run check`: type check (`astro check`); keep it at 0 errors
- `npm run build`: production build to `dist/`; fails on purpose if a walkthrough is unreviewed or its line ranges don't exist
- `npm run explain <slug>`: draft a walkthrough with the Claude API (needs `ANTHROPIC_API_KEY` in `.env`)

## Layout

- `src/pages/index.astro`, `src/pages/projects/[slug].astro`, `src/pages/404.astro`: the live design. Name and links stay fixed on the left while the machine, projects, about and career path scroll on the right. Components in `src/alt/` (`Machine.astro`, `CopyEmail.astro`, `AltLayout.astro`, `alt.css`, `Icon.astro`). Fonts are self-hosted through `@fontsource-variable`.
- `src/clay/`: the clay parts. `models.ts` gives each project its model and field colour, `Shelf.astro` lists projects as models, `Showcase.astro` shows a project's own screens. Pictures are in `public/clay/`, made by `scripts/clay/render.py` (Blender's `bpy`) and `finish.py`. `strip-<n>.webp` is a before-and-after pair where the second strip is n times the first.
- `src/pages/notebook/`: the original "engineering notebook" design, kept as a backup and marked noindex. Uses `src/layouts/BaseLayout.astro`, `src/components/`, `src/styles/global.css`. Don't delete it.
- Branch `backup-notebook`: older layout with the notebook at `/` and the current design at `/alt`.
- `src/content/projects/*.mdx`: one hand-written file per project (role, stack, results, key files, pinned `repo` + `commit`).
- `src/content/explanations/*.json`: one walkthrough per project, same slug. `reviewed: false` blocks production builds.
- `src/lib/`: `source.ts` (reads code from GitHub at a pinned commit), `validate.ts` (line-range checks), `project.ts` (loads and highlights), `notes.ts` (formats notes, `[[glossary]]` terms from `src/data/glossary.ts`).
- `src/components/explorer/ProjectExplorer.tsx`: the shared "Explain this" code viewer (React island), styled per design via CSS variables.
- `src/data/site.ts`: name, email, links, description, certifications. `resumePath` names the resume file in `public/`.

## Rules

- List only projects a visitor can open: the code is public on GitHub, or there's a `demoUrl` that works without it. Until then keep `status: draft`, which leaves the project out of production builds.
- Hakim's wording rule (2026-12-29): project pages don't mention Claude or Claude Code as the way a project was built. Say what it does, how it works and what Hakim is learning from it. Don't claim the code was hand-written either.
- Never invent facts: results and numbers come only from Hakim's resume or what he says. Label demo data as sample data. `career-ops` is someone else's open-source project; never present it as his.
- Walkthrough line ranges point at a pinned commit. When code shown in a walkthrough changes, bump the project's `commit`, update the explanation's `commit` and ranges (or re-run `npm run explain`), and have Hakim re-review.
- Ask before every commit and before every push. Pushing to `main` deploys the live site.
- Keep the warm direction for the live design (Bricolage Grotesque + Figtree, soft tints with tangerine, teal, sun and grape, real dark mode, clay in the same colours). Bounce easing and Geist are user-approved; their detector ignores are in `.impeccable/config.json`.
- Hakim's rule (2026-12-29): no project is shown as just a picture of code. Each has `shots` of the thing itself: `main` and `detail` at 1440x900, `phone` at 390x844, in `public/projects/<slug>/`, with made-up data only.
- Design work uses the project skills in `.claude/skills/` (impeccable, design-taste-frontend, web-design-guidelines). Critique snapshots are in `.impeccable/critique/`.

## Demos

`public/demos/<slug>/` holds a finished app served as it is. `care-planner` is the demo build with made-up people; the real app's repository stays private. `windows-baseline-checker` is a sample report for a made-up PC, and `cobol-to-java` is the `showcase/` page from its own repository. `payroll-tax-calculator` is a static copy of the Angular page with results worked out in advance by the COBOL program, in $50 steps up to $15,000, because the real page needs its Java service.

`public/social/r2/<slug>.jpg` is the picture shown when a project page is shared. `scripts/social/make.mjs` draws them from the built pages; run it after a project's screens or title change. `src/pages/sitemap.xml.ts` lists live projects by itself.

## Deploy

Cloudflare Workers Builds deploys `main` automatically. `wrangler.jsonc` uploads `dist/` as static assets; its `name` must match the Worker (`applai`). Node 24 is pinned in `.node-version`. No Cloudflare adapter: the site is fully static.

Cloudflare keeps serving the old copy of a file in `public/` when its contents change but its address doesn't (seen 2026-12-30 with the resume, screens and a demo). Give a changed file a new name, update what links to it, and redirect the old address in `public/_redirects` if people may have it.

## Adding a project

1. Push the code to GitHub (public).
2. Add `src/content/projects/<slug>.mdx` with `repo: HakimGtat/<repo>`, a full `commit` SHA, role, stack, results, 2–5 key files and `shots`. Give it a model and a colour in `src/clay/models.ts`.
3. Set `status: live`. The home page picks it up by itself, in `order`.
4. Optional: `npm run explain <slug>`, review and fix the draft, set `"reviewed": true`. Without a walkthrough the page still shows the write-up and the code.

## Still open

- Custom domain: none yet. `site` in `astro.config.mjs` is the workers.dev address; change it there if the address changes.
- Taken off the site because their code isn't public: Markov prefetcher, LiDAR scanner, network servers, Breezy, image decompressor. Their text is in git history (`d7f28cb`, `src/pages/index.astro`). ApplAi is listed with `privateNote`, because its code and demo aren't public; give it real screens (`shots`) once there are some.
