// Draws the picture each project page shows when its link is shared: public/social/r2/<slug>.jpg, 1200 by 630.
//   npm run build && npx astro preview --port 4555    (in one terminal)
//   node scripts/social/make.mjs                      (needs Playwright installed)
// Run it again after a project's screens or title change.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:4555';
mkdirSync('public/social/r2', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light', reducedMotion: 'reduce' });
await page.goto(base);
const slugs = await page.$$eval('a[href^="/projects/"]', (links) => [
  ...new Set(links.map((a) => a.getAttribute('href').split('/')[2])),
]);
for (const slug of slugs) {
  await page.goto(`${base}/projects/${slug}/`);
  await page.evaluate(async () => {
    const title = document.querySelector('.title').textContent;
    // A project with no screens yet shows its clay model large instead.
    const show = document.querySelector('.show, .stage');
    const field = getComputedStyle(show).getPropertyValue('--field');
    const screen = show.querySelector('.screen')?.getAttribute('src');
    const model = document.querySelector('.head img, .stage img').getAttribute('src');
    const heading = getComputedStyle(document.querySelector('.title')).fontFamily;
    document.body.innerHTML = `
      <div style="position:fixed;inset:0;background:${field};overflow:hidden;color:#2a2140">
        <img src="${model}" style="position:absolute;object-fit:contain;${screen ? 'left:44px;top:34px;width:230px;height:230px' : 'right:30px;top:-10px;width:650px;height:650px'}">
        <div style="position:absolute;left:64px;bottom:58px;width:430px">
          <p style="font:800 62px/1.02 ${heading.replaceAll('"', "'")};letter-spacing:-0.03em;margin:0;text-wrap:balance">${title}</p>
          <p style="font-size:26px;font-weight:600;margin:22px 0 0">Abdelhakim Gtat</p>
        </div>
        ${screen ? `<img src="${screen}" style="position:absolute;left:540px;top:84px;width:880px;height:550px;object-fit:cover;object-position:left top;border-radius:18px;box-shadow:0 24px 60px -18px rgba(42,33,64,.5)">` : ''}
      </div>`;
    await Promise.all([...document.images].map((i) => i.decode()));
    await document.fonts.ready;
  });
  await page.screenshot({ path: `public/social/r2/${slug}.jpg`, type: 'jpeg', quality: 88 });
  console.log(slug);
}
await browser.close();
