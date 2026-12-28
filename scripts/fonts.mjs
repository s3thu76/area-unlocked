/** The page's lettering, written into the styles so nothing has to be fetched. */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const FONTS = [
  { family: 'Sofia Sans', package: 'sofia-sans', weights: [400, 600, 700] },
  { family: 'Sofia Sans Extra Condensed', package: 'sofia-sans-extra-condensed', weights: [800] },
];

/** Which characters are in which file, so a browser only unpacks the ones it needs. */
const SUBSETS = {
  latin:
    'U+0-FF,U+131,U+152-153,U+2BC,U+2C6,U+2DA,U+2DC,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2039-203A,U+20AC,U+2122',
  'latin-ext': 'U+100-130,U+132-151,U+154-17E,U+192,U+218-21B,U+1E80-1E85,U+1E9E,U+1EF2-1EF3',
};

export async function fontFaces() {
  const faces = FONTS.flatMap((font) =>
    font.weights.flatMap((weight) =>
      Object.keys(SUBSETS).map((subset) => fontFace(font, weight, subset)),
    ),
  );
  return (await Promise.all(faces)).join('\n');
}

async function fontFace({ family, package: name }, weight, subset) {
  const file = require.resolve(
    `@fontsource/${name}/files/${name}-${subset}-${weight}-normal.woff2`,
  );
  const data = await readFile(file, 'base64');
  return `@font-face{font-family:"${family}";font-weight:${weight};font-display:swap;src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${SUBSETS[subset]}}`;
}
