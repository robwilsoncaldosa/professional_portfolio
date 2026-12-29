# Rob Caldosa, portfolio

Two sides of one person.

- **Professional** (`/`): work, approach to AI, career, stack, certificates and contact. Made for people who hire.
- **After Hours** (`/after-hours`): four short episodes in four art styles, drawn live with three.js and GLSL.
- `/projects` and `/certifications` hold the complete lists.

## Versions

| Version | Live | Code |
| --- | --- | --- |
| Current | [robwilsoncaldosa.vercel.app](https://robwilsoncaldosa.vercel.app) | `main` |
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
| Employers | `config/experience-data.config.ts` |
| Skills (each must be backed by a job, project or certificate) | `config/stack.config.ts` |
| Certificates | `config/certification-data.config.ts` |
| Colour pairs | `config/themes.config.ts` |
| After Hours words, games and credits | `config/after-hours.config.ts` |

The pin portrait on the home page is `lib/hero/relief.ts`. The After Hours stage is `lib/after-hours/stage.ts`, and each
episode in `lib/after-hours/episodes/` follows the contract in `lib/after-hours/types.ts`.
