# gastroflow-web

React dashboard (Vite SPA) for Gastroflow, the multi-tenant SaaS for restaurants in Germany.
It talks to `gastroflow-back` and consumes the shared `@kvnann/gastroflow-*` packages.

## Prerequisites

- Node 24
- pnpm 11
- `NODE_AUTH_TOKEN`: a GitHub token with `read:packages`, used to install `@kvnann/*` from
  GitHub Packages (the registry is set in `.npmrc`)

## Setup

```sh
export NODE_AUTH_TOKEN=<token>
pnpm install
cp .env.example .env
pnpm dev
```

The dev server listens on http://localhost:5173 (fixed port).

Always use `localhost`, never `127.0.0.1`, for both the web app and the API
(`VITE_API_URL=http://localhost:3000`). The refresh cookie is `SameSite=Strict` and the two
host names are different sites, so mixing them loses the session on reload.

## Configuration

The API URL is read at runtime from `window.__GF_CONFIG__ = { apiUrl }`, served as
`/config.js` (generated at container start from `API_URL`). In development
`public/config.js` leaves it undefined and `VITE_API_URL` is used instead.

## Scripts

| Script           | Purpose                       |
| ---------------- | ----------------------------- |
| `pnpm dev`       | Start the dev server          |
| `pnpm build`     | Typecheck and build to `dist` |
| `pnpm preview`   | Serve the production build    |
| `pnpm lint`      | ESLint and Prettier check     |
| `pnpm typecheck` | TypeScript check              |
| `pnpm test`      | Vitest                        |
| `pnpm format`    | Prettier write                |

## Styling

Design tokens come from `@kvnann/gastroflow-ui-tokens`. A Vite plugin renders them as
`--gf-*` CSS variables and `src/styles/global.css` maps the Tailwind theme to them. UI
primitives in `src/components/ui` are shadcn components using those theme tokens.
