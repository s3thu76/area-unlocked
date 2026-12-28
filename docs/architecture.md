# Architecture

Area Unlocked is one HTML page. There is no server, no framework and no map library. This page explains how the parts fit together, and why some of them are the way they are.

## The parts

```mermaid
flowchart TD
    app[app.js<br>what's going on, and what happens next]
    app --> ui[ui/<br>start screen, analysis, list, picture]
    app --> map[map/<br>painting, streets, names, gestures]
    app --> analysis[analysis/<br>explorer type, blind spots]
    app --> cities[cities/<br>built-in and live cities]
    cities --> services[services/<br>questions to OpenStreetMap]
    app --> saved[saved-maps.js<br>what the browser remembers]
    app --> link[share-link.js<br>a map inside a link]
```

`app.js` is the only file that knows about all the others. The modules below it don't import each other's state. They get what they need as arguments and report back through callbacks. `analysis/`, `cities/` and `share-link.js` never touch the page, so they run in the tests as they are.

A **city** is the central object: a name, a list of areas and where they are. It has the same shape whether it shipped with the page or was built a second ago, so nothing further down cares which it is. [`cities/area.js`](../src/cities/area.js) and [`cities/built-in.js`](../src/cities/built-in.js) describe it field by field.

## Distances

Everything on the map is measured in pixels at zoom level 12, counted from the middle of the city. Numbers stay small, one unit is the same distance in every direction (24 metres in London, 38 in Singapore), and drawing needs nothing more than a scale and an offset. [`lib/projection.js`](../src/lib/projection.js) does the conversion.

## Drawing the map

Painting a city with its streets can take longer than one frame of an animation. So [`map/map-view.js`](../src/map/map-view.js) paints it once, a bit larger than the screen, and slides that picture around while you drag:

1. A finger moves. The painted picture is drawn again, shifted and scaled. This is nearly free.
2. If its edge would come into view, or it gets too blurry, the map is repainted in a quick version without small streets.
3. When everything has been still for a tenth of a second, it's painted once more in full detail.

Names, the pulse around your position and the outline under the mouse are on a second canvas on top.

When you unlock an area, there are two pictures: one from just before and one from just after. Daylight is a growing circle through which you see the second one.

### Streets

Streets, water and parks come from OpenFreeMap as [vector tiles](https://github.com/mapbox/vector-tile-spec). A tile holds far more than this map shows, so [`map/vector-tile.js`](../src/map/vector-tile.js) reads only the four layers it needs and skips the rest without decoding it. If the tiles don't arrive, the neighbourhoods are drawn without them.

## The built-in cities

The city files in [`data/`](../data) take 1.2 MB. In the page they take 200 KB:

- **Shared borders are stored once.** Two neighbours refer to the same line, one of them backwards. [TopoJSON](https://github.com/topojson/topojson) finds those lines.
- **Corners are snapped to a grid** of 2 to 4 metres and stored as the step from the last corner.
- **Small numbers take one character.** [`lib/varint.js`](../src/lib/varint.js) writes five bits per character, and most steps fit in one or two.

A city is only unpacked when it's opened.

## Any other city

```mermaid
sequenceDiagram
    participant You
    participant Page
    participant Nominatim
    participant QLever
    You->>Page: "Lisbon", or your location
    Page->>Nominatim: Where is Lisbon?
    Page->>QLever: Which neighbourhoods are around here?
    Page->>Page: Keep the well-known ones, give each its ground
    Page->>QLever: What's closest to each of them?
    Page->>You: A map
```

OpenStreetMap usually knows where the middle of a neighbourhood is, but not where it ends. So [`cities/live.js`](../src/cities/live.js) gives each one the ground that's closer to it than to any other, up to 1.7 km away. The borders are a guess, and the app says so.

Some judgement goes into choosing which neighbourhoods to show. A place counts for more if it's a proper district, has a Wikipedia article, or is close to the centre. "Sector 17" and "Block B" are left out unless that's how the whole city works.

Every step can fail without taking the page down:

| If this doesn't answer | Then                                                       |
| ---------------------- | ---------------------------------------------------------- |
| Nominatim              | QLever looks the city up by its exact name                 |
| QLever, for the names  | Overpass is asked instead                                  |
| QLever, for the counts | The map works, but can't say what kind of explorer you are |
| All of them            | The page says so, and the nine built-in cities still work  |

The result is kept in the browser, so a city is only built once.

## Privacy

The app has no server of its own, so there is nowhere for your map to go. Unlocked areas are in the browser's own storage. A shared link carries the map inside itself, one bit per area, after the `#`, a part of the address that browsers don't send to servers.

Three things do leave the device, to draw the map: which part of the map you're looking at (to OpenFreeMap), the name of a city you type (to Nominatim), and, for a city that isn't built in, a position rounded to about a kilometre (to QLever, or to Overpass if that's down).

## The build

[`scripts/build.mjs`](../scripts/build.mjs) bundles the code and styles with [esbuild](https://esbuild.github.io), packs the cities, turns the fonts into text and puts it all into `src/index.html`. It takes a fraction of a second.

One file has its price: the browser can't cache the parts separately. In return, there is nothing to configure on any web host, and no part that can go missing. The page opens straight from a folder.

## Tests

- **Unit tests** ([`tests/unit`](../tests/unit)) check the analysis against the real nine cities, that landmarks are in the right neighbourhood, that packing changes nothing, and what happens when a service is down.
- **Browser tests** ([`tests/browser`](../tests/browser)) use the page like a person would, in Chromium, Firefox and WebKit, on laptop and phone sizes. The outside services are replaced with stand-ins.

Both run on every push. If they pass on `main`, the page is published.
