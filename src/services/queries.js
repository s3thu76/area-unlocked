/** The questions the page asks QLever, which answers SPARQL over all of OpenStreetMap. */
import { KINDS, PARK_TAGS, VISITOR_TAGS } from '../kinds.js';

const PREFIXES = [
  'PREFIX k:<https://www.openstreetmap.org/wiki/Key:>',
  'PREFIX g:<http://www.opengis.net/ont/geosparql#>',
  'PREFIX f:<http://www.opengis.net/def/function/geosparql/>',
  'PREFIX s:<https://qlever.cs.uni-freiburg.de/spatialSearch/>',
].join(' ');

const KM_PER_DEGREE = 111;
const LARGEST_PARK = 600; // in thousands of square metres, so one forest can't swallow a district

const point = (longitude, latitude) => `"POINT(${longitude} ${latitude})"^^g:wktLiteral`;
const oneLine = (query) => `${PREFIXES} ${query.replace(/\s+/g, ' ').trim()}`;

/** Named places of the given kinds ("suburb", "quarter"…) around a point. */
export function placesQuery({ latitude, longitude, kinds, reachInMetres }) {
  const wanted = kinds.map((kind) => `"${kind}"`).join(' ');
  return oneLine(`
    SELECT ?n ?e ?p ?pop ?wp (f:centroid(?w) AS ?c) {
      VALUES ?p {${wanted}}
      ?x k:place ?p ; k:name ?n ; g:hasGeometry/g:asWKT ?w .
      OPTIONAL {?x k:name:en ?e}
      OPTIONAL {?x k:population ?pop}
      OPTIONAL {?x k:wikipedia ?wp}
      SERVICE s: {
        _:c s:algorithm s:s2 ; s:left ?w ; s:right ?q ; s:maxDistance ${reachInMetres} ; s:payload ?u .
        { VALUES (?u ?q) { (1 ${point(longitude, latitude)}) } }
      }
    }`);
}

/** Cities and towns with exactly this name. */
export function cityQuery(name) {
  const quoted = JSON.stringify(name);
  return oneLine(`
    SELECT ?n ?pop (f:centroid(?w) AS ?c) {
      VALUES ?p {"city" "town"}
      { ?x k:name ${quoted} } UNION { ?x k:name:en ${quoted} }
      ?x k:place ?p ; k:name ?n ; g:hasGeometry/g:asWKT ?w .
      OPTIONAL {?x k:population ?pop}
    }`);
}

/**
 * How many places of each kind are closest to each site.
 * The answer has one row per site (?i): ?a1 to ?a6 for the kinds in kinds.js, ?a7 for places for
 * visitors, and ?a8 for parkland in thousands of square metres.
 */
export function countsQuery(sites, reachInKm) {
  const things = Object.entries(groupTags()).map(
    ([key, values]) => `{ VALUES (?v ?c) {${values.join(' ')}} ?x k:${key} ?v }`,
  );
  things.push('{ ?x k:office ?v . BIND(5 AS ?c) }'); // an office is any office tag, so no list
  const columns = [1, 2, 3, 4, 5, 6, 7].map((c) => `(SUM(IF(?c=${c},1,0)) AS ?a${c})`);
  const points = sites.map(([, longitude, latitude], i) => `(${i} ${point(longitude, latitude)})`);
  return oneLine(`
    SELECT ?i ${columns.join(' ')} (SUM(?m) AS ?a8) {
      { SELECT ?c ?w {
        ${things.join(' UNION ')}
        ?x g:hasGeometry/g:asWKT ?w .
        VALUES ?p {${outlineOf(sites, reachInKm)}}
        FILTER(f:sfIntersects(?p,?w))
      } }
      BIND(f:centroid(?w) AS ?g)
      BIND(IF(?c=8,FLOOR(f:metricArea(?w)/1000),0) AS ?n)
      BIND(IF(?n>${LARGEST_PARK},${LARGEST_PARK},?n) AS ?m)
      SERVICE s: {
        _:c s:algorithm s:s2 ; s:left ?g ; s:right ?q ; s:maxDistance ${reachInKm * 1000} ;
          s:numNearestNeighbors 1 ; s:payload ?i .
        { VALUES (?i ?q) {${points.join(' ')}} }
      }
    } GROUP BY ?i`);
}

/** Every tag that counts, grouped by key, with the column it adds to. */
function groupTags() {
  const byKey = {};
  const add = (tags, column) => {
    for (const [key, values] of Object.entries(tags)) {
      if (values === '*') continue;
      byKey[key] ||= [];
      for (const value of values.split(' ')) byKey[key].push(`("${value}" ${column})`);
    }
  };
  KINDS.forEach((kind, i) => add(kind.tags, i + 1));
  add(VISITOR_TAGS, 7);
  add(PARK_TAGS, 8);
  return byKey;
}

/** A rectangle around all sites, so the database only looks at this one city. */
function outlineOf(sites, reachInKm) {
  const longitudes = sites.map(([, longitude]) => longitude);
  const latitudes = sites.map(([, , latitude]) => latitude);
  const north = reachInKm / KM_PER_DEGREE;
  const east = north / Math.cos((latitudes[0] * Math.PI) / 180);
  const w = (Math.min(...longitudes) - east).toFixed(3);
  const e = (Math.max(...longitudes) + east).toFixed(3);
  const s = (Math.min(...latitudes) - north).toFixed(3);
  const n = (Math.max(...latitudes) + north).toFixed(3);
  return `"POLYGON((${w} ${s},${e} ${s},${e} ${n},${w} ${n},${w} ${s}))"^^g:wktLiteral`;
}
