/** A made-up city: a hub in the middle and suburbs on a grid around it, about 1 km apart. */
export function madeUpCity({
  size = 7,
  kind = 'suburb',
  name = (i) => `Suburb ${letters(i)}`,
} = {}) {
  const places = [
    { name: 'Testville', kind: 'city', population: 500_000, wellKnown: true, lat: 50, lon: 8 },
  ];
  const half = (size - 1) / 2;
  for (let i = 0; i < size * size; i++) {
    places.push({
      name: name(i),
      kind,
      population: 0,
      wellKnown: false,
      lat: 50 + (Math.floor(i / size) - half) * 0.009,
      lon: 8 + ((i % size) - half) * 0.014,
    });
  }
  return places;
}
const letters = (i) => String.fromCharCode(65 + Math.floor(i / 26), 97 + (i % 26));
