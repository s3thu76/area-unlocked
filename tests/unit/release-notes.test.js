import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { notesFor } from '../../scripts/release-notes.mjs';

const read = (file) => readFile(new URL(`../../${file}`, import.meta.url), 'utf8');

test('the current version is in the changelog', async () => {
  const { version } = JSON.parse(await read('package.json'));
  const notes = notesFor(await read('CHANGELOG.md'), `v${version}`);
  assert.ok(notes.length > 50);
  assert.doesNotMatch(notes, /^## /m, 'only one version');
  assert.doesNotMatch(notes, /\]: http/, 'no link list');
});

test('a version nobody wrote about is an error', () => {
  assert.throws(() => notesFor('# Changelog\n\n## [1.0.0]\n', 'v9.9.9'), /no section for v9\.9\.9/);
});
