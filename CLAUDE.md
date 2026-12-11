# OH MY DOG dashboard — notes for Claude

- Live site: https://pet-store-dashboard-topaz.vercel.app/ (Vercel deploys `main` automatically on every push).
- The whole app is `index.html` (Arabic, RTL, no build step). Tests: `cd tests && node suite.js` (Playwright, must all pass before pushing).
- Data lives in Supabase project `lyenvxsfgjylogtbxgem` (shared with an unused gym backup — never touch its other tables).
  - Shop tables: `public.petshop_docs` (path, col, data jsonb) and `public.petshop_team` (allowed login emails). Schema: `supabase/schema.sql`.
  - Run SQL through the Supabase Management API (`POST https://api.supabase.com/v1/projects/lyenvxsfgjylogtbxgem/database/query`); the access token is a network secret on the cloud environment "pet-store-dashboard".
  - Collections in `petshop_docs.col`: products, sales, expenses, counts, draws, todo, customers, payments, closes, costs, meta (settings).
- Shop login: `shop@ohmydog.test` (password known to the owner).
- Workflow for a change: edit `index.html` → add/adjust a test group in `tests/suite.js` → run the suite → commit → `git push origin main` → check the live site picked it up.
- Price/stock-only changes can be done directly in `petshop_docs` (they appear on every phone immediately, no deploy needed).
