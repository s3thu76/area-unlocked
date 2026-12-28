# The data

Each file in [`cities/`](cities) is one city: its neighbourhoods, their borders and how many shops, bars, offices and so on each one has. They are ordinary [GeoJSON](https://geojson.org) files, so you can open one here on GitHub and see it on a map, or edit it with [geojson.io](https://geojson.io).

The build packs all nine into about 200 KB inside the page ([`scripts/pack-cities.mjs`](../scripts/pack-cities.mjs)). Nothing in this folder is loaded separately.

## What's in a city file

The `city` block at the top describes the city:

| Field       | Meaning                                                          |
| ----------- | ---------------------------------------------------------------- |
| `id`        | Short name used in shared links and saved maps. Never change it. |
| `view`      | The part to show first: west, south, east, north                 |
| `timeZones` | Visitors from here see this city behind the start screen         |
| `regions`   | The parts of the city, in the order they are listed              |
| `credit`    | Where the borders come from, shown in the app                    |

Every neighbourhood is one line with these properties:

| Property                                | Meaning                                                               |
| --------------------------------------- | --------------------------------------------------------------------- |
| `name`, `region`                        | What it's called and which part of the city it's listed under         |
| `shops`, `food`, `nightlife`, `culture` | Places counted in OpenStreetMap, by [these tags](../src/kinds.js)     |
| `offices`, `everyday`, `visitor`        | The same for offices, everyday services, and hotels and sights        |
| `parkKm2`                               | Parkland, in square kilometres                                        |
| `isPark`                                | Set for places like Central Park, which are parks whatever is counted |
| `kind`                                  | Set by hand where the counts miss the obvious (16 areas in all)       |

Features with `"role": "background"` are land that isn't a neighbourhood, such as an airport. They are drawn but can't be unlocked.

## Changing something

**A border or a name.** Edit the file, then run `npm test`. Give neighbours exactly the same corner points where they touch, or a gap will show between them. If you rename an area, people who had unlocked it will lose it, because saved maps go by name.

**A label that's plainly wrong.** Set `kind` to one of `shopping`, `food`, `nightlife`, `culture`, `offices`, `everyday` or `parks`. Use it sparingly: the point is that the data decides.

**The order.** Don't change it. Shared links store areas by their position in the file, so a new area goes at the end.

**A new city.** Add a file, put its name in [`cities/index.json`](cities/index.json), and list its sources below. The [tests](../tests/unit/cities.test.js) check every file for open borders, double names and missing counts.

## Where it comes from

Some borders are better than others:

- **Published**: someone drew and released them.
- **Drawn**: only the outer lines are official. The ones between neighbourhoods were drawn for this project, halfway between the centres of neighbouring areas.
- **Mixed**: published borders for the well-known areas, drawn ones for the rest.

| City          | Areas | Borders   | Source                                             | Licence                     |
| ------------- | ----: | --------- | -------------------------------------------------- | --------------------------- |
| New York      |   273 | Published | [Pediacities NYC Neighborhoods][nyc] by Ontodia    | [ODC-By 1.0][odc-by]        |
| London        |   251 | Drawn     | Borough lines from the [London Datastore][lon]     | [OGL v2][ogl]               |
| Singapore     |    81 | Published | [Master Plan 2014 subzones][sin] by the URA        | Singapore Open Data Licence |
| Mumbai        |    99 | Drawn     | Ward lines from [DataMeet][bom]                    | [CC BY-SA 2.5 IN][by-sa-in] |
| Chennai       |   101 | Drawn     | City limits from [DataMeet][maa]                   | [CC BY-SA 2.5 IN][by-sa-in] |
| San Francisco |    69 | Published | Planning Neighborhoods, from [DataSF][sf]          | [PDDL 1.0][pddl]            |
| Los Angeles   |   168 | Published | [Mapping L.A.][la] by the Los Angeles Times        | [CC BY-SA 2.0][by-sa] ¹     |
| Chicago       |    98 | Published | [Boundaries - Neighborhoods][chi], City of Chicago | City of Chicago data terms  |
| Durham        |    64 | Mixed     | [Durham Hoods][rdu] by Phillip Bost                | MIT                         |

¹ As [recorded on Wikimedia Commons][la-licence]. The newspaper's own terms could not be checked.

[nyc]: http://data.beta.nyc/dataset/pediacities-nyc-neighborhoods
[lon]: https://data.london.gov.uk/dataset/statistical-gis-boundary-files-london
[sin]: https://data.gov.sg/collections/1708/view
[bom]: https://github.com/datameet/Municipal_Spatial_Data/tree/master/Mumbai
[maa]: https://github.com/datameet/Municipal_Spatial_Data/tree/master/Chennai
[sf]: https://www.sf.gov/reports--april-2017--datasf-terms-use
[la]: https://en.wikipedia.org/wiki/Mapping_L.A.
[la-licence]: https://commons.wikimedia.org/wiki/File:Mapping_L.A._City_neighborhood_boundaries.svg
[chi]: https://data.cityofchicago.org/d/9wp7-iasj
[rdu]: https://github.com/PhillipBost/durham-hoods-geojson
[odc-by]: https://opendatacommons.org/licenses/by/1-0/
[ogl]: https://www.nationalarchives.gov.uk/doc/open-government-licence/version/2/
[by-sa-in]: https://creativecommons.org/licenses/by-sa/2.5/in/
[by-sa]: https://creativecommons.org/licenses/by-sa/2.0/
[pddl]: https://opendatacommons.org/licenses/pddl/1-0/

What was changed, city by city:

- **New York** starts from [Hodges Ward Elliott's version](https://github.com/HodgesWardElliott/custom-nyc-neighborhoods), which adds East Williamsburg and Hamilton Heights. Ten large areas, such as Midtown and the Upper East Side, were split into the neighbourhoods people know. Airports and small islands became background.
- **Singapore** starts from [this conversion](https://github.com/yinshanyang/singapore). Many of the 323 subzones were merged into areas people would name.
- **San Francisco** had its larger areas split.
- **Los Angeles** had a few very small areas merged into a neighbour.
- **Durham** kept the borders of well-known areas. The gaps between them were filled in.
- All of them were simplified to a few metres.

London, San Francisco, Los Angeles, Chicago and Durham came by way of [Click That 'Hood](https://github.com/codeforgermany/click_that_hood), which has made a great many neighbourhood maps easy to use.

### Place counts

All counts are from [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap contributors, available under the [Open Database License](https://opendatacommons.org/licenses/odbl/). They were made in December 2026 with [QLever](https://qlever.dev), a search engine that can query the whole of OpenStreetMap at once.

They are close estimates. Each area was represented by a handful of points, placed so that the nearest one nearly always belongs to the area a shop is really in, and every shop was counted for its nearest point. Some cities are also mapped far more completely than others. That's why the app only ever compares areas within one city.

### On screen

Streets, water and parks are not in this repository. They come from [OpenFreeMap](https://openfreemap.org) while you look at the map, © [OpenMapTiles](https://www.openmaptiles.org/), data from OpenStreetMap.

The lettering is [Sofia Sans](https://github.com/lettersoup/Sofia-Sans), under the SIL Open Font License 1.1.

## Reusing it

Most of these sources ask for credit, and some ask for the same licence on whatever you make from them. If you reuse a city file, keep to the licence in that city's row for the borders, and to the Open Database License for the counts.

## Notices

These sources ask for their own words to be passed on.

**London.** Contains National Statistics data © Crown copyright and database right 2015. Contains Ordnance Survey data © Crown copyright and database right 2015.

**Chicago.** This site provides applications using data that has been modified for use from its original source, www.cityofchicago.org, the official website of the City of Chicago. The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness of any of the data provided at this site. The data provided at this site is subject to change at any time. It is understood that the data provided at this site is being used at one's own risk.

**Durham Hoods**, Copyright (c) 2014 Phillip Bost / Durham Hoods, and **Click That 'Hood**, Copyright (c) 2013-2021 Code for America, are both under the MIT License:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
