import { getEntry, type CollectionEntry } from 'astro:content';
import { highlight } from './project';
import { formatNote } from './notes';
import { readSourceFile } from './source';

const MAX_LINES = 13;

export interface Excerpt {
  file: string;
  html: string;
  title: string;
  noteHtml: string;
}

// The home page previews a project with a real piece of its walkthrough: the shortest step, cut to a
// few lines, with the first paragraph of its note. Only reviewed walkthroughs are ever quoted.
export async function loadExcerpt(project: CollectionEntry<'projects'>): Promise<Excerpt | null> {
  const { repo, commit } = project.data;
  if (!repo || !commit) return null;
  const explanation = await getEntry('explanations', project.id);
  if (!explanation?.data.reviewed || explanation.data.steps.length === 0) return null;

  const size = (s: { lines: [number, number] }) => s.lines[1] - s.lines[0];
  const step = [...explanation.data.steps].sort((a, b) => size(a) - size(b))[0];
  const code = await readSourceFile(repo, commit, step.file);
  const [start, end] = step.lines;
  const lines = code.split('\n').slice(start - 1, Math.min(end, start - 1 + MAX_LINES));

  return {
    file: step.file,
    html: await highlight(lines.join('\n'), step.file, start),
    title: step.title,
    noteHtml: formatNote(step.note.split(/\n\s*\n/)[0]),
  };
}

// Projects without a picture show the top of their main file instead.
export async function loadPeek(project: CollectionEntry<'projects'>, lines = 16): Promise<string | null> {
  const { repo, commit, files } = project.data;
  if (!repo || !commit) return null;
  const code = await readSourceFile(repo, commit, files[0].path);
  return highlight(code.split('\n').slice(0, lines).join('\n'), files[0].path);
}
