<div align="center">

# recipes

**things i cook, sorted by how i actually think about them.**

A minimalist recipe lookup and food blog. Recipes are grouped by vibe, not cuisine: the bougie ones that are annoying to make but low key impress, instant food made fancy, salads with no real cooking, the mid-but-comforting ones, and the ones that feed a crowd.

[![Next.js](https://img.shields.io/badge/Next.js-16-000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

</div>

---

## 🚀 Getting started

Requires Node.js 26 (see `.nvmrc`) and [pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev   # http://localhost:3000
```

## 📝 Content

Content will be edited from the owner's admin panel ([SherRao/admin](https://github.com/SherRao/admin)) through this site's signed content API at `/api/admin/v1`, the same contract the portfolio uses. The design lives in `openspec/`.

## 🧰 Scripts

| Command             | What it does                                      |
| ------------------- | ------------------------------------------------- |
| `pnpm dev`          | Start the dev server                              |
| `pnpm build`        | Build for production, with type checking          |
| `pnpm start`        | Serve the production build                        |
| `pnpm lint`         | Run Oxlint (warnings fail)                        |
| `pnpm format:check` | Check formatting with Oxfmt (`pnpm format` fixes) |
| `pnpm test`         | Run unit tests (Vitest)                           |
| `pnpm test:e2e`     | Run end-to-end tests against the production build |

Run `pnpm build` before `pnpm test:e2e`, and `pnpm exec playwright install chromium` once.

## 🤝 Contributing

Commits follow [Conventional Commits](https://www.conventionalcommits.org) (checked by commitlint). Code is linted with Oxlint and formatted with Oxfmt. Changes start as OpenSpec proposals (`/opsx:explore`, `/opsx:propose`).

## 🚢 Releasing

`live` is production (Vercel deploys it). Don't push to it directly.

1. Merge PRs into `main`. [release-please](https://github.com/googleapis/release-please) keeps a release PR open with the next version and changelog.
2. When you're ready to ship, merge the release PR. This tags the release and merges it into `live`, which deploys.

---

<div align="center">
<sub>made in waterloo, on 🍁</sub>
</div>
