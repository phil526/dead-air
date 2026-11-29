// Turns the single-file build into a page for a Claude artifact:
// node scripts/artifact.mjs <out.html>
// The artifact host supplies its own <html>/<head>/<body>, so only the title,
// styles, the app container and the inlined script are kept.
import { readFileSync, writeFileSync } from 'node:fs';
const out = process.argv[2];
const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
const script = html.match(/<script type="module"[^>]*>([\s\S]*?)<\/script>/);
// the app container, with the "please stand by" page that shows while the script arrives and the
// small script that writes start-up errors on it
const at = html.indexOf('<div id="app">'), app = at < 0 ? '' : html.slice(at, html.indexOf('<script type="module"', at));
if (!script || !styles || !app.includes('boot')) throw new Error('build output not recognised');
const page = `<title>DEAD AIR</title>
<style>:root{color-scheme:dark}
${styles}</style>
${app}
<script type="module">${script[1]}</script>
`;
writeFileSync(out, page);
console.log(`artifact page written: ${out} (${(page.length / 1024).toFixed(0)} KB)`);
