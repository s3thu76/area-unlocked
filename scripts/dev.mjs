/** Build, serve, and do it again whenever a file changes. Open pages reload by themselves. */
import { watch } from 'node:fs';
import { build } from './build.mjs';
import { serve } from './serve.mjs';

const RELOAD = "\nnew EventSource('/_reload').onmessage = () => location.reload();";
const FOLDERS = ['src', 'data', 'public'];

async function rebuild() {
  const started = performance.now();
  try {
    await build({ minify: false, addScript: RELOAD });
    console.log(`Built in ${Math.round(performance.now() - started)} ms`);
  } catch (error) {
    console.error(error.message); // keep going, the next save may fix it
  }
}

await rebuild();
const server = serve(Number(process.env.PORT) || 5173);

let timer = 0;
for (const folder of FOLDERS) {
  watch(new URL(`../${folder}/`, import.meta.url), { recursive: true }, () => {
    clearTimeout(timer); // editors often save in several steps
    timer = setTimeout(async () => {
      await rebuild();
      server.reload();
    }, 60);
  });
}
