/** Prints one version's part of the changelog: node scripts/release-notes.mjs v1.0.0 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const CHANGELOG = new URL('../CHANGELOG.md', import.meta.url);

/** @param {string} version  with or without the "v" */
export function notesFor(changelog, version) {
  const wanted = `## [${version.replace(/^v/, '')}]`;
  const sections = changelog.split(/^(?=## )/m);
  const section = sections.find((text) => text.startsWith(wanted));
  if (!section) throw new Error(`CHANGELOG.md has no section for ${version}`);
  const [, ...lines] = section.split('\n');
  return lines
    .filter((line) => !/^\[.+\]: http/.test(line)) // the link list at the end of the file
    .join('\n')
    .trim();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(notesFor(await readFile(CHANGELOG, 'utf8'), process.argv[2] || ''));
}
