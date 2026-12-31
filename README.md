<div align="center">

<img src="app/icon.png" width="72" alt="">

# Anas Galaxy

**A portfolio you walk through instead of scroll.**

Two black holes lead to two 3D worlds: a desert town with my work, and a rainy Japanese night with my games.

[![CI](https://github.com/muzvn00/portfolio-next/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/muzvn00/portfolio-next/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-a6e3d4)](LICENSE)

[Live site](https://www.anasmasti.com) · [Projects](https://www.anasmasti.com/projects) · [Contact](https://www.anasmasti.com/contact)

<img src="app/opengraph-image.jpg" width="720" alt="Two black holes, violet and teal, between the names Anas Masti and Muzvn00">

</div>

## Run it locally

```sh
git clone https://github.com/muzvn00/portfolio-next.git
cd portfolio-next
npm ci
npm run dev
```

Then open <http://localhost:3000>. Without settings the site shows the content in `lib/catalog` and cannot send messages. Both the live content and the messages need the values in [.env.example](.env.example).

## Features

- **Two worlds to explore** on foot with a keyboard, a mouse, touch or only the scroll wheel, with guides, rooms, cats and hidden things.
- **A plain page for everything**, for readers in a hurry and for devices that cannot draw 3D.
- **Sharpness that follows the device.** The size of the picture is chosen from the measured cost of each frame.
- **Reduced motion** is respected, and the pages can be read without JavaScript.
- **Live feeds** of my Medium stories and YouTube videos.
- **Content from a database.** A new project or skill is one new row, not a new release.

## How it works

Next.js serves the pages. React Three Fiber and three.js draw the worlds, which are modelled in Blender with their light baked into the textures. The black holes are shaders that bend the light behind them. A server action checks each message and passes it to a separate API, so its key never reaches the browser.

## Requirements

- Node 26.13.1 and npm 11
- A browser with WebGL 2 for the 3D worlds

## Limits

- The rooms were built with 12 frames for projects, 7 stands for chests and 5 frames for About. The first rows, by `order`, fill them. The plain pages show every row.
- The message limit per visitor is kept in the memory of each server instance. The API behind it enforces the overall limit.
- The browser tests that enter a world need a graphics card, so CI leaves them out.

<details>
<summary>Project layout</summary>

| Folder              | What is in it                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| `app`               | Pages, feeds and the contact action                                                              |
| `components/worlds` | The 3D worlds: `scene` draws, `model` holds places and rules, `hud` is everything laid over them |
| `components/places` | The frame of the plain pages                                                                     |
| `lib/catalog`       | Projects, skills and links                                                                       |
| `scripts/worlds`    | Blender and sound scripts that make the files in `public`                                        |
| `tests`             | Unit tests, and browser tests in `tests/browser`                                                 |

</details>

<details>
<summary>Adding content</summary>

Projects, skills and About live in three MongoDB collections, read through the API behind `CONTACT_API_URL`. A new row is on the site within about five minutes. If the database is down, the last good page stays.

A row for `projects`:

```json
{
  "id": "my-app",
  "name": "My app",
  "category": "Mobile Apps",
  "description": "What it does, in one or two sentences.",
  "technologies": ["React Native", "Expo"],
  "image": "https://portfolio-images.anasmasti-pro.workers.dev/projects/my-app.png",
  "links": [
    { "label": "Source", "href": "https://github.com/yovi-labs/my-app" }
  ],
  "order": 5
}
```

| Collection | Required                                | Optional                                              |
| ---------- | --------------------------------------- | ----------------------------------------------------- |
| `projects` | `id`, `name`, `category`, `description` | `technologies`, `image`, `imageAlt`, `links`, `order` |
| `skills`   | `id`, `title`, `description`            | `technologies`, `projects` (ids), `chest`, `order`    |
| `about`    | `id`, `title`, `text`                   | `lines` (small print in its frame), `links`, `order`  |

- `id` has only small letters, digits and hyphens, and is used once.
- `order` sorts from small to large. Rows without it come last.
- `image` is a picture in the private repository `portfolio-images`, which Cloudflare puts online, or one on raw.githubusercontent.com.
- `links` start with `https://`.
- `chest` is one of `frontend`, `backend`, `mobile`, `tools`, `quality`, `design` and `ai`.

A row that breaks these rules is left out and named in the server log. The others stay.

</details>

<details>
<summary>Commands</summary>

| Command                                         | What it does                         |
| ----------------------------------------------- | ------------------------------------ |
| `npm run dev`                                   | Development server                   |
| `npm run build` and `npm start`                 | Production build                     |
| `npm run typecheck`, `npm run lint`, `npm test` | Checks and unit tests                |
| `npm run test:e2e`                              | Browser tests against a running site |

</details>

## Visitors

Visitors who are on the site at the same moment see each other: as small ships with a name in front of the black holes, and as people in both worlds and their rooms. Everybody gets a name on the first visit and can change it, or choose to see nobody and be seen by nobody.

The room they meet in is a WebSocket of the backend (`worker/` in portfolio-backend). Its address is `NEXT_PUBLIC_VISITORS_URL`, read when the site is built. Without it, or when the backend is down, everybody is simply alone.

## Security

Report security problems [privately](SECURITY.md).

## License

The code is under the [MIT license](LICENSE). Some media is not: the sounds and the Muzvn00 wordmark are for noncommercial use only, and the names and logos of companies belong to them. Sources of the fonts and sounds are listed in [asset-provenance.json](public/asset-provenance.json).
