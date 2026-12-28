# Contributing

Thanks for having a look. There are two good ways to help.

## Without code

You know your city better than a database does. [Open an issue](https://github.com/s3thu76/area-unlocked/issues/new/choose) if

- a neighbourhood is missing, misplaced or called something nobody calls it,
- an area has a label that makes no sense,
- something doesn't work on your phone or laptop.

If a shop or a bar is missing from the counts, the best place to fix it is [OpenStreetMap](https://www.openstreetmap.org) itself. Then everyone benefits.

## With code

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm run dev
```

[The architecture notes](docs/architecture.md) show how things fit together. To change a border, a name or a label, or to add a city, see [the data notes](data/README.md#changing-something).

Before you open a pull request, run

```bash
npm run format
npm run check
```

and, if you changed anything people see or touch, the browser tests:

```bash
npx playwright install
npm run test:browser
```

You can also use a browser you already have: `CHROME_PATH=/path/to/chrome npm run test:browser -- --project=chrome --project=android`.

## Releasing

1. Give the new version its own heading in [the changelog](CHANGELOG.md), and set it in `package.json`.
2. [Publish a release](https://github.com/s3thu76/area-unlocked/releases/new) with a tag such as `v1.1.0`.

A workflow then tests that version once more, attaches the finished page, and copies the notes from the changelog if you left them empty. The site doesn't wait for a release. It always shows the latest tested version of `main`.

## A few ground rules

- **Keep it one page.** No runtime dependencies, no server, nothing that needs an account.
- **It has to work without the outside services.** They are free, run by other people, and sometimes down.
- **Never change the order of areas in a city file.** Shared links depend on it.
- **Write like a person.** Short sentences, plain words, and a joke only where it doesn't get in the way.
