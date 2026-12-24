> **Independent Nimi adaptation** of [Mail-0/Zero](https://github.com/Mail-0/Zero)
>
> Nimi maintains this unofficial fork. No upstream endorsement is implied. [Report issues with this version to Nimi](https://github.com/nimiplatform/nimi/issues).
>
> Upstream maintainers are welcome to take over the integration. We honor requests to remove it even when the license allows continued use. [Adaptation policy](https://github.com/nimiplatform/nimi/blob/main/OPEN_SOURCE_ADAPTATIONS.md) · [ecosystem@nimi.ai](mailto:ecosystem@nimi.ai)

# Zero (Nimi App Adaptation)

Local-first, keyboard-driven unified email studio adapted from [Mail-0/Zero](https://github.com/Mail-0/Zero) for Nimi (`managed-web` + `web`).

## Upstream Attribution & Baseline

- **Upstream repository**: https://github.com/Mail-0/Zero
- **Baseline commit**: `4b642df`
- **Upstream owner & license**: Copyright (c) 2025 Zero Email, licensed under the **MIT License** (preserved in [`LICENSE`](./LICENSE)).
- **Adaptation notes**: Pruned the upstream Next.js / React Router / Cloudflare Workers / Drizzle / PostgreSQL / Google OAuth server monorepo into a crisp, zero-login-wall, local-first Vite + React + TypeScript Nimi app while preserving Zero's Superhuman/Linear-inspired 3-pane dark/light unified inbox UX, Priority/Updates/Newsletters triage, keyboard shortcuts (`j`/`k`/`e`/`s`/`r`/`c`), RFC 5322 `.eml` import/export, JSON backup/restore, on-demand Nimi AI Mail Copilot (`mail_copilot` slot), and cross-app `integration.provide` (`io.github.nimiplatform.zero.mail.v1`).

## Development

```bash
pnpm install
pnpm run sync
pnpm run dev:web        # http://127.0.0.1:4473
pnpm run typecheck
pnpm run test:app
pnpm run build
pnpm run build:web
pnpm run check
pnpm run pack
```

## License

MIT — see [`LICENSE`](./LICENSE).
