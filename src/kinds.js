/**
 * What a place is for. Every neighbourhood ends up as one of these kinds, and each kind has one
 * colour everywhere: on the map, in the charts and in the shared picture.
 *
 * The order matters. It matches the stored counts, which run shops to everyday places, then places
 * for visitors, then park area.
 *
 * `tags` are the OpenStreetMap tags counted for that kind. "*" means any value.
 */
export const KINDS = [
  {
    id: 'shopping',
    name: 'Shopping',
    area: 'Shopping area',
    areas: 'shopping areas',
    place: 'shop',
    places: 'shops',
    colour: '#d65497',
    ink: '#fff',
    tags: {
      shop: 'clothes shoes jewelry department_store mall gift books electronics cosmetics furniture',
    },
  },
  {
    id: 'food',
    name: 'Food',
    area: 'Food area',
    areas: 'food areas',
    place: 'place to eat',
    places: 'places to eat',
    colour: '#d87200',
    ink: '#0b2b33',
    tags: { amenity: 'restaurant cafe fast_food' },
  },
  {
    id: 'nightlife',
    name: 'Nightlife',
    area: 'Nightlife area',
    areas: 'nightlife areas',
    place: 'bar',
    places: 'bars, pubs and clubs',
    colour: '#9551eb',
    ink: '#fff',
    tags: { amenity: 'bar pub nightclub' },
  },
  {
    id: 'culture',
    name: 'Culture',
    area: 'Culture area',
    areas: 'culture areas',
    place: 'museum or theatre',
    places: 'museums, theatres and cinemas',
    colour: '#e4d600',
    ink: '#0b2b33',
    tags: { amenity: 'theatre arts_centre cinema', tourism: 'museum gallery' },
  },
  {
    id: 'offices',
    name: 'Offices',
    area: 'Office area',
    areas: 'office areas',
    place: 'office',
    places: 'offices',
    colour: '#54a3ef',
    ink: '#0b2b33',
    tags: { office: '*' },
  },
  {
    id: 'everyday',
    name: 'Everyday life',
    area: 'Everyday area',
    areas: 'everyday areas',
    place: 'everyday place',
    places: 'groceries, schools and other everyday places',
    colour: '#f0ebdc',
    ink: '#0b2b33',
    tags: {
      amenity: 'pharmacy school place_of_worship clinic dentist',
      shop: 'supermarket convenience hairdresser laundry bakery',
    },
  },
  {
    id: 'parks',
    name: 'Parks',
    area: 'Park area',
    areas: 'parks',
    place: 'park',
    places: 'parks',
    colour: '#59d8b3',
    ink: '#0b2b33',
    tags: {},
  },
];

/** Positions in the list above. */
export const OFFICES = 4;
export const EVERYDAY = 5;
export const PARKS = 6;

/** Positions of the two extra numbers stored with each area's counts. */
export const VISITOR_COUNT = 6;
export const PARK_AREA = 7; // in thousands of square metres

/** An area in a city whose places could not be counted. */
export const UNKNOWN = -1;

/** Counted as well: how much is there for visitors, and how much parkland. */
export const VISITOR_TAGS = { tourism: 'museum attraction hotel hostel guest_house' };
export const PARK_TAGS = { leisure: 'park garden nature_reserve' };

const PLAIN = { id: 'unknown', area: 'Neighbourhood', colour: '#8fc7cf', ink: '#0b2b33' };

export const kindOf = (area) => (area.kind === UNKNOWN ? PLAIN : KINDS[area.kind]);
