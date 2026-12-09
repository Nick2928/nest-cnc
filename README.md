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
