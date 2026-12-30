# Rob Wilson Abejo Caldosa, portfolio

Two sides of one person.

- **Professional** (`/`): experience, work, skills, how I use AI, certificates and contact. Minimal, made for people who hire.
- **After Hours** (`/after-hours`): coding for fun, three games in development, the daily ride and a first pull-up, cut together on shared shapes and drawn live with three.js and GLSL.
- `/projects` and `/certifications` hold the complete lists. `/versions` shows every version of this site on one screen.

## Versions

| Version | Live | Code |
| --- | --- | --- |
| Current | [robwilsoncaldosa.vercel.app](https://robwilsoncaldosa.vercel.app) | `main` |
| 2 | [robwilsoncaldosa-v1.vercel.app](https://robwilsoncaldosa-v1.vercel.app) | [`v1`](https://github.com/robwilsoncaldosa/professional_portfolio/tree/v1), named before the book was counted |
| 1 | [The notebook](https://robwilsoncaldosa.github.io/Portfolio/) | [`Portfolio`](https://github.com/robwilsoncaldosa/Portfolio) |

## Run it

```bash
pnpm install
pnpm dev
```

`pnpm build` makes the production build, `pnpm lint` checks the code.

## Where things are

| To change | Edit |
| --- | --- |
| Name, title, email, links, menu | `config/site.config.ts` |
| Projects, and which ones the home page shows | `config/project-data.config.ts` |
| Systems that stay inside a company, in words only | `config/private-work.config.ts` |
| Employers, and where their logo sits on `public/logos/pins.webp` | `config/experience-data.config.ts` |
| Skills (each must be backed by a job, project or certificate) | `config/skills.config.ts` |
| Certificates | `config/certification-data.config.ts` |
| Colours | the first lines of `app/globals.css` |
| After Hours words, games and the ending | `config/after-hours.config.ts` |
| Game trailers and their posters | `public/games/` |
| Paintings, fighters and models from the three games | `public/after-hours/play/` |
| After Hours sounds (CC0 recordings and music made for the site, see `CREDITS.md` there) | `public/after-hours/audio/` |

The After Hours stage is `lib/after-hours/stage.ts`, and each
episode in `lib/after-hours/episodes/` follows the contract in `lib/after-hours/types.ts`.
