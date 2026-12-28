/**
 * Builds the whole app into one file, dist/index.html.
 *
 * Script, styles, lettering and the nine cities all go inside it, so there is nothing else to load
 * and nothing that can go missing. It works from any web address, or straight from a folder.
 */
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { fontFaces } from './fonts.mjs';
import { packCities } from './pack-cities.mjs';

const ROOT = new URL('../', import.meta.url);
const DIST = new URL('dist/', ROOT);
const path = (relative) => fileURLToPath(new URL(relative, ROOT));

/** Phones from around 2020 and newer. esbuild rewrites anything they wouldn't understand. */
const BROWSERS = ['chrome87', 'edge88', 'firefox78', 'safari14.1'];

export async function build({ minify = true, addScript = '' } = {}) {
  const [page, icon, project, script, styles, fonts, cities] = await Promise.all([
    readFile(new URL('src/index.html', ROOT), 'utf8'),
    readFile(new URL('public/icon.svg', ROOT), 'utf8'),
    readFile(new URL('package.json', ROOT), 'utf8').then(JSON.parse),
    bundle('src/main.js', { format: 'iife', minify }),
    bundle('src/styles/index.css', { minify }),
    fontFaces(),
    packCities(),
  ]);

  const parts = {
    '%BANNER%': `Area Unlocked ${project.version}. Built from ${project.repository.url.slice(4, -4)}`,
    '%SITE%': project.homepage,
    '%ICON%': `data:image/svg+xml,${encodeURIComponent(icon.trim())}`,
    '/* %STYLES% */': `/* Lettering: Sofia Sans, SIL Open Font License 1.1 */\n${fonts}\n${styles}`,
    '"%CITIES%"': JSON.stringify(cities),
    '/* %SCRIPT% */': script + addScript,
  };
  const html = fill(page, parts);

  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });
  await cp(path('public'), path('dist'), { recursive: true });
  await writeFile(new URL('index.html', DIST), html);
  return Buffer.byteLength(html);
}

async function bundle(entry, options) {
  const { outputFiles } = await esbuild.build({
    entryPoints: [path(entry)],
    bundle: true,
    write: false,
    charset: 'utf8',
    target: BROWSERS,
    ...options,
  });
  return outputFiles[0].text.trim();
}

/** Put every part in its place. A "</script" inside a part would end the page early. */
function fill(page, parts) {
  return Object.entries(parts).reduce((html, [mark, part]) => {
    if (!html.includes(mark)) throw new Error(`src/index.html has no ${mark}`);
    if (/<\/(script|style)/i.test(part)) throw new Error(`${mark} would close its own tag`);
    return html.replaceAll(mark, () => part);
  }, page);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const size = await build();
  console.log(`dist/index.html  ${Math.round(size / 1024)} KB`);
}
