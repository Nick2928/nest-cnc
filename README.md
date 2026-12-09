# NEST CNC

A local-first CNC workflow platform for nesting, DXF diagnostics, quoting, and shop operations.

## Product principles
- CAD geometry and source files stay in the user's browser/device.
- Cloud services store account, order, quote metadata, and operational records only.
- Never upload source DXF/SVG geometry unless a future feature explicitly requires it and the user opts in.
- Keep the nesting engine isolated behind a typed adapter so the proven geometry core can be integrated without coupling it to the UI.

## Stack
- Next.js App Router
- React + TypeScript
- Tailwind CSS
- Lucide React icons

## Development
```bash
npm install
npm run dev
```

## Current status
Phase 1: SaaS application shell and dashboard. Module screens are product-ready UI foundations; engine execution, authentication, persistence, billing, and cloud APIs are not wired yet.

## Privacy boundary
Browser-side CAD parsing, preview, geometry transforms, and nesting belong in Web Workers. Cloud APIs must accept order/business metadata only, not CAD file contents or geometry payloads.

## Deploy to Cloudflare Workers

This repository is configured for **Cloudflare Workers + OpenNext**.

1. In Cloudflare, open the `nest-cnc` Worker → **Settings → Builds**.
2. Connect this GitHub repository and select the `main` production branch.
3. Set the root directory to `/`.
4. Set **Build command** to `npx @opennextjs/cloudflare build`.
5. Set **Deploy command** to `npx @opennextjs/cloudflare deploy`.
6. Set **Preview command** to `npx @opennextjs/cloudflare preview`.
7. Save settings, then retry the deployment.

The Worker name in `wrangler.jsonc` is `nest-cnc` and must match the Worker name in the Cloudflare dashboard. Use Node.js 22 for the build environment.

The OpenNext adapter creates the Worker bundle in `.open-next/`. The application UI is hosted by Cloudflare, while CAD file reading, geometry processing, nesting, validation, and exports are intended to execute locally in browser Web Workers. Do not add CAD source files or derived geometry to Cloudflare storage.
