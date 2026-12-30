import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const shot = z.object({ src: z.string(), caption: z.string() });

// Hand-written project pages. Everything factual (role, results) lives here, never in AI drafts.
const projects = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/content/projects' }),
  schema: z
    .object({
    title: z.string(),
    summary: z.string().max(140),
    order: z.number().default(100),
    status: z.enum(['live', 'draft']).default('live'),
    // "owner/name" on GitHub, or "self" for this site's own repo.
    // Leave repo, commit and files out for a project that has a public demo but private code.
    repo: z.string().optional(),
    // Pinned commit SHA. "working-tree" is allowed for repo: self until the first push.
    commit: z.string().optional(),
    role: z.string(),
    stack: z.array(z.string()).min(1),
    results: z.array(z.string()).default([]),
    files: z
      .array(z.object({ path: z.string(), label: z.string().optional() }))
      .max(5)
      .default([]),
    // A running version visitors can use, such as /demos/<slug>/.
    demoUrl: z.string().optional(),
    demoLabel: z.string().default('Try the demo'),
    // For a project with nothing public to open yet: says so on its page, in place of a source link.
    privateNote: z.string().optional(),
    // The project's own screens, never a picture of code. main and detail are 1440x900 windows, phone is 390x844.
    shots: z.object({ main: shot, detail: shot.optional(), phone: shot.optional() }).optional(),
    demo: z
      .object({
        type: z.enum(['video', 'youtube', 'image']),
        src: z.string(),
        poster: z.string().optional(),
        caption: z.string().optional(),
      })
      .optional(),
    })
    .refine((p) => Boolean(p.privateNote) || Boolean(p.demoUrl) || Boolean(p.repo && p.commit && p.files.length), {
      message: 'Give visitors something to open: a demoUrl, or repo + commit + files. If nothing is public yet, say so in privateNote.',
    }),
});

// AI-drafted, human-reviewed explanations. One JSON file per project, same slug.
const explanations = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/explanations' }),
  schema: z.object({
    reviewed: z.boolean(),
    model: z.string().optional(),
    commit: z.string(),
    overview: z.string(),
    steps: z
      .array(
        z.object({
          title: z.string(),
          file: z.string(),
          lines: z.tuple([z.number().int().min(1), z.number().int().min(1)]),
          note: z.string(),
        }),
      )
      .max(6),
  }),
});

export const collections = { projects, explanations };
