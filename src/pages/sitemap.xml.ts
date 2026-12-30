import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

// The pages search engines should list. The notebook backup is left out on purpose.
export const GET: APIRoute = async ({ site }) => {
  const projects = await getCollection('projects', (p) => p.data.status === 'live');
  const urls = ['/', ...projects.map((p) => `/projects/${p.id}/`)].map((path) => new URL(path, site).href);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
};
