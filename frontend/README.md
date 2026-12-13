# Scientific Instruments BMS – frontend (DEMO)

Next.js 15 App Router client for the Scientific Instruments demo system. See the [project README](../README.md) for setup,
demo accounts and documentation.

```bash
cp .env.example .env.local   # BACKEND_URL (server-side only)
npm run dev                  # http://localhost:3000
npm run typecheck && npm run lint && npm test
npm run test:e2e             # requires the backend on :8000 with seeded data
```
