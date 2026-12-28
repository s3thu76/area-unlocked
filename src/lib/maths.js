export const clamp = (value, low, high) => (value < low ? low : value > high ? high : value);

export const sum = (values) => values.reduce((total, value) => total + value, 0);

export const mean = (values) => (values.length ? sum(values) / values.length : 0);

/** Standard deviation, never quite zero, so it is always safe to divide by. */
export function deviation(values) {
  const middle = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - middle) ** 2))) || 1e-9;
}

/** The box around a list of boxes. A box is [left, top, right, bottom]. */
export const boxAround = (boxes) => [
  Math.min(...boxes.map((box) => box[0])),
  Math.min(...boxes.map((box) => box[1])),
  Math.max(...boxes.map((box) => box[2])),
  Math.max(...boxes.map((box) => box[3])),
];
