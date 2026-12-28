<p align="center">
  <a href="https://s3thu76.github.io/area-unlocked/">
    <img src="docs/images/hero.webp" alt="Area Unlocked on a laptop, showing New York with 24 of 273 neighbourhoods unlocked, and on a phone, showing Mumbai with 19 of 99.">
  </a>
</p>

<h1 align="center">Area Unlocked</h1>

<p align="center">
  Tap the neighbourhoods you've been to.<br>
  Find out what kind of explorer you are, and what you keep missing.
</p>

<p align="center">
  <a href="https://s3thu76.github.io/area-unlocked/"><strong>Try it with your city</strong></a>
</p>

<p align="center">
  <a href="https://github.com/s3thu76/area-unlocked/actions/workflows/ci.yml"><img src="https://github.com/s3thu76/area-unlocked/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
  <a href="https://s3thu76.github.io/area-unlocked/"><img src="https://img.shields.io/website?url=https%3A%2F%2Fs3thu76.github.io%2Farea-unlocked%2F&label=site" alt="Whether the site is up"></a>
  <img src="https://img.shields.io/badge/runtime_dependencies-0-59d8b3" alt="No runtime dependencies">
</p>

## What it does

<table>
  <tr>
    <td align="center" valign="top" width="33%"><img src="docs/images/map.webp" alt="The map on a phone, with neighbourhoods lit up in different colours" height="400"></td>
    <td align="center" valign="top" width="33%"><img src="docs/images/analysis.webp" alt="The analysis, with a bar for each kind of area" height="400"></td>
    <td align="center" valign="top" width="33%"><img src="docs/images/picture.webp" alt="The picture to share, with a map, an explorer type and a score" height="320"></td>
  </tr>
  <tr>
    <td valign="top"><strong>Unlock.</strong> Your city starts under fog. Tap a neighbourhood and daylight spreads over it.</td>
    <td valign="top"><strong>Find out.</strong> Three areas are enough for an explorer type, your blind spots and a tourist-or-local score.</td>
    <td valign="top"><strong>Share.</strong> Make a picture sized for a LinkedIn post, or a link that opens your map.</td>
  </tr>
</table>

- **Any city.** Nine are built in, with 1,204 neighbourhoods between them: New York, London, Singapore, Mumbai, Chennai, San Francisco, Los Angeles, Chicago and Durham. Type any other one and its map is drawn on the spot from OpenStreetMap.
- **Your map is yours.** There is no account and no server. What you unlock stays in your browser.
- **Any browser.** Every change is tested in the engines behind Chrome, Firefox and Safari, on laptop and phone sizes.
- **One file.** The whole app is a single 400 KB page. Save it, and it opens without internet, just without the streets.

## Which one are you?

| Explorer type              | You get it for                                        |
| -------------------------- | ----------------------------------------------------- |
| **The Second Dinner**      | Going to food areas far more than your city suggests  |
| **The Last Train Home**    | The same, but nightlife                               |
| **The Window Shopper**     | The same, but shops                                   |
| **The Gallery Drifter**    | The same, but culture                                 |
| **The Bench Collector**    | The same, but parks                                   |
| **The Office Escapee**     | The same, but offices. Are you sure it was a day off? |
| **The Honorary Local**     | Going where people actually live                      |
| **The Postcard Collector** | Seeing everything that's on the fridge magnets        |
| **The All-Rounder**        | No pattern at all                                     |
| **The Completionist**      | Unlocking 60% of a city                               |
| **Basically the Mayor**    | Unlocking 90% of it                                   |

[How the analysis works](docs/analysis.md) explains what counts as a food area, and why it's never about the number of restaurants alone.

## How it works

```mermaid
flowchart LR
    subgraph build [When it's built]
        cities[City files] --> page[One HTML page]
        source[Source code] --> page
    end
    page --> which{Which city?}
    which -->|One of the nine| inside[Borders and counts<br>are in the page]
    which -->|Any other| osm[Neighbourhoods and counts<br>from OpenStreetMap]
    inside --> compare[Compare each area<br>with its own city]
    osm --> compare
    compare --> map[Map, explorer type<br>and picture]
```

It's plain JavaScript drawing on a canvas, with no framework and no map library. [The architecture notes](docs/architecture.md) cover how a whole city stays smooth on a phone, how a map is built for a city nobody prepared, and how 1,204 neighbourhoods fit into 200 KB.

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/s3thu76/area-unlocked.git
cd area-unlocked
npm install
npm run dev
```

Then open <http://localhost:5173>. The page reloads whenever you save a file.

| Command                | What it does                                           |
| ---------------------- | ------------------------------------------------------ |
| `npm run dev`          | Build, serve and rebuild on every change               |
| `npm run build`        | Write the finished page to `dist/`                     |
| `npm test`             | Check the analysis, the city files and everything else |
| `npm run test:browser` | Use the app in real browsers                           |
| `npm run check`        | Formatting, code style and tests in one go             |

`dist/index.html` is the entire app. Put it on any web host and it works.

## What's where

```text
data/cities/     One GeoJSON file per city. Open one on GitHub to see it on a map.
docs/            How the app and its analysis work
public/          The icon, and the picture shown when someone shares the link
scripts/         Build, development server, and packing the cities
src/
  analysis/      Explorer types, blind spots and suggestions
  cities/        Built-in cities, live cities, and what makes a food area a food area
  map/           Painting, streets, names and gestures
  services/      Talking to OpenStreetMap
  ui/            Start screen, analysis, list and picture
  app.js         Ties it all together
tests/           Unit tests, and tests that use the app in a browser
```

## Contributing

Is a border wrong, or is your neighbourhood called something else? [Open an issue](https://github.com/s3thu76/area-unlocked/issues/new/choose), no code needed. To change something yourself, start with [CONTRIBUTING.md](CONTRIBUTING.md).

## Credits

Place data from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), streets by [OpenFreeMap](https://openfreemap.org) and [OpenMapTiles](https://www.openmaptiles.org/), place search by [QLever](https://qlever.dev), city search by [Nominatim](https://nominatim.org). Neighbourhood borders come from nine different sources, all [listed with their licences](data/README.md#where-it-comes-from). The lettering is [Sofia Sans](https://github.com/lettersoup/Sofia-Sans).

Made by Sethuram Senthil Kumar, on vacation, pinned to the bed by a sleeping dog.

## Licence

The code is © 2026 Sethuram Senthil Kumar. The map data and the lettering keep their own licences, which are [listed here](data/README.md).
