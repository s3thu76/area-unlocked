# How the analysis works

Unlock three areas and the app tells you what kind of explorer you are. This page explains where that comes from. The code is in [`src/cities/profile.js`](../src/cities/profile.js) and [`src/analysis/`](../src/analysis).

## What an area is like

Every place on OpenStreetMap has tags, and the tags say what it's for. The app counts seven kinds:

| Kind          | What counts                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------- |
| Shopping      | Clothes, shoes, jewellery, books, gifts, electronics, cosmetics and furniture shops, department stores and malls |
| Food          | Restaurants, cafes and fast food                                                                                 |
| Nightlife     | Bars, pubs and nightclubs                                                                                        |
| Culture       | Museums, galleries, theatres, cinemas and arts centres                                                           |
| Offices       | Anything mapped as an office                                                                                     |
| Everyday life | Groceries, bakeries, hairdressers, laundries, pharmacies, clinics, schools and places of worship                 |
| Parks         | Parks, gardens and nature reserves, by area                                                                      |

The exact tags are in [`src/kinds.js`](../src/kinds.js).

Counting alone doesn't get you far. Every city has more restaurants than museums, so almost everything would be a food area. What matters is what an area has **unusually much of, for its city**:

1. Work out what share of an area's places each kind makes up.
2. Pull that share towards the city's average, as if the area had 18 more perfectly ordinary places. An area with one shop and nothing else is not a shopping district.
3. See how far each share is above or below the rest of the city, measured in standard deviations.
4. The kind that stands out most wins, as long as it rests on more than a place or two. If nothing stands out, it's an everyday area.

Parks are different, because one park can be bigger than a hundred shops. An area is a park if parkland covers more than 30% of it and there's little else, or if it's plainly a park, like Central Park. Sixteen areas have their kind set by hand, where the counts miss the obvious. Canary Wharf is an office area, whatever its lunch options say.

## Your explorer type

The first rule that fits decides:

| #   | If                                                                                          | You are                      |
| --- | ------------------------------------------------------------------------------------------- | ---------------------------- |
| 1   | You've unlocked fewer than three areas                                                      | Just landed                  |
| 2   | You've unlocked 90% of the city                                                             | Basically the Mayor          |
| 3   | You've unlocked 60% of the city                                                             | The Completionist            |
| 4   | The places in this city couldn't be counted                                                 | The Wanderer                 |
| 5   | Your areas rank very high for visitors, and 70% of them are in the most visitor-heavy fifth | The Postcard Collector       |
| 6   | No kind of area is at least ten percentage points more common on your map than in the city  | The All-Rounder              |
| 7   | One of them is, and you've been to at least two of those areas                              | One of the seven types below |

| Your thing    | You are             |
| ------------- | ------------------- |
| Shopping      | The Window Shopper  |
| Food          | The Second Dinner   |
| Nightlife     | The Last Train Home |
| Culture       | The Gallery Drifter |
| Offices       | The Office Escapee  |
| Everyday life | The Honorary Local  |
| Parks         | The Bench Collector |

Rule 5 has an exception. If one kind of area dominates your map by 45 points or more, that says more about you than the postcards do.

## Tourist or local

For each area, the app compares places for visitors (hotels, hostels, museums and sights) with everyday ones (groceries, schools and so on), then ranks all areas in the city from least to most visited. The slider shows the average rank of the ones you've been to.

## What you keep missing

The app looks for the two kinds of area that are furthest below the city's share on your map. For each, it picks a good example you haven't been to: typical of its kind, lively, and not far from somewhere you know. The remaining suggestions are simply next door to you.

It never tells you to visit more offices.

## What it can't tell you

- **OpenStreetMap is made by volunteers.** Some cities are mapped down to the last kiosk, others aren't. That's why everything is compared within one city, and never between two.
- **Borders are a matter of opinion.** Ask two locals where SoHo ends. For some cities the lines are published, for others they are estimates. [The data notes](../data/README.md) say which is which.
- **The counts are from December 2026** for the built-in cities. For any other city, they are looked up when you open it.
