/** A soft square of cloud that repeats without a seam. It covers everywhere you haven't been. */

const SIZE = 256;
const BLOBS = 34;

let texture = null;

export function fogTexture() {
  texture ||= drawFog();
  return texture;
}

function drawFog() {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  const image = context.createImageData(SIZE, SIZE);

  const random = repeatableRandom(7); // the same clouds for everyone, every time
  const blobs = Array.from({ length: BLOBS }, (_, i) => ({
    x: random() * SIZE,
    y: random() * SIZE,
    radius: 24 + random() * 52,
    sign: i % 2 ? 1 : -1,
  }));

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const height = blobs.reduce((total, blob) => total + blobAt(blob, x, y), 0);
      const grain = random() - 0.5; // hides the banding that smooth gradients show on some screens
      const [red, green, blue] = height > 0 ? [5, 6.4, 6.2] : [4, 6.4, 6.4];
      const pixel = (y * SIZE + x) * 4;
      image.data[pixel] = 27 + height * red + grain;
      image.data[pixel + 1] = 76 + height * green + grain;
      image.data[pixel + 2] = 85 + height * blue + grain;
      image.data[pixel + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Distances wrap around the edges, which is what makes the square repeat without a seam. */
function blobAt(blob, x, y) {
  let dx = Math.abs(x - blob.x);
  let dy = Math.abs(y - blob.y);
  if (dx > SIZE / 2) dx = SIZE - dx;
  if (dy > SIZE / 2) dy = SIZE - dy;
  const closeness = 1 - (dx * dx + dy * dy) / (blob.radius * blob.radius);
  return closeness > 0 ? blob.sign * closeness * closeness : 0;
}

function repeatableRandom(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}
