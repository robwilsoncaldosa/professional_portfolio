# Rob Caldosa, portfolio

Two sides of one person.

- **Professional** (`/`): experience, work, skills, how I use AI, certificates and contact. Minimal, made for people who hire.
- **After Hours** (`/after-hours`): coding for fun, three games in development, the road home and a first pull-up, drawn live with three.js and GLSL.
- `/projects` and `/certifications` hold the complete lists.

## Versions

| Version | Live | Code |
| --- | --- | --- |
| Current | [robwilsoncaldosa.vercel.app](https://robwilsoncaldosa.vercel.app) | `main` |
| 2 | [robwilsoncaldosa-v2.vercel.app](https://robwilsoncaldosa-v2.vercel.app) | [`v2`](https://github.com/robwilsoncaldosa/professional_portfolio/tree/v2) |
| 1 | [robwilsoncaldosa-v1.vercel.app](https://robwilsoncaldosa-v1.vercel.app) | [`v1`](https://github.com/robwilsoncaldosa/professional_portfolio/tree/v1) |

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
| Projects, and which four are featured | `config/project-data.config.ts` |
| Employers, and where their logo sits on `public/logos/wall.webp` | `config/experience-data.config.ts` |
| Skills (each must be backed by a job, project or certificate) | `config/skills.config.ts` |
| Certificates | `config/certification-data.config.ts` |
| Colours | the first lines of `app/globals.css` |
| After Hours words, games and credits | `config/after-hours.config.ts` |
| Game trailers and their posters | `public/games/` |
| Paintings, fighters and models from the three games | `public/after-hours/play/` |
| After Hours sounds (all CC0, see `CREDITS.md` there) | `public/after-hours/audio/` |

The pin portrait and the logo wall on the home page are in `lib/pins/`. The After Hours stage is `lib/after-hours/stage.ts`, and each
episode in `lib/after-hours/episodes/` follows the contract in `lib/after-hours/types.ts`.
