# OpenDIU

Free, open-source student apps for Daffodil International University, in one web app. Students build and maintain it through GitHub pull requests.

**Open it: [opendiu.themathaypoka.workers.dev](https://opendiu.themathaypoka.workers.dev)**

OpenDIU is a community project. It is not an official university service.

## What works today

| App | Status | What it does |
| --- | --- | --- |
| Launcher and search | Working | Opens any app from the dock, or with Ctrl K / ⌘ K |
| Settings | Working | Holds your profile, wallpaper and greeting position |
| Routine | Planned | Shows your classes, free rooms and teachers' schedules |
| Cover page | Working | Makes assignment and lab report covers as PDFs, with scanned pages and other PDFs attached |
| Question bank | Planned | Searches past mid, final and quiz papers as text |

Routine and Question bank have a page in the app that lists what they will do. The [blueprint](docs/blueprint.md) covers them in full.

There are no accounts. Your profile, wallpaper photo and scanned pages stay in your browser and are never uploaded.

## Run it

You need [Node.js](https://nodejs.org) 22.19 or newer and [pnpm](https://pnpm.io/installation).

```sh
git clone https://github.com/sajided/opendiu.git
cd opendiu
pnpm install
pnpm dev
```

Then open http://localhost:3000.

## Contribute

Students from every department are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to add an app, fix a bug or prepare data for your department.

## Documentation

- [Blueprint](docs/blueprint.md): why OpenDIU exists and what version 1 includes
- [Architecture](docs/architecture.md): how the code is organised and where data is kept
- [Design](DESIGN.md): colours, text, layout and icons, so every app feels like one product
- [Testing](docs/testing.md): how to check a change before you submit it
- [Deployment](docs/deployment.md): how the site is published, and how to undo a bad release
- [Data](docs/data.md): where routines, courses and past papers will go, and what not to submit

## License

The code is under the [MIT License](LICENSE). University documents, such as question papers, and the university's name and logo belong to their original owners and are not covered by it.
