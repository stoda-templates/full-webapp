---
allowed-tools: Read, Write
---
Help the user add a new page to their app.

Ask the user:
1. What should the page be called? (e.g., "dashboard", "settings", "about")
2. What should be on the page? (brief description)

Then:
1. Create the page file at `src/app/{page-name}/page.tsx`
2. Use Tailwind CSS for styling
3. If the page needs data from the database, create a corresponding API route at `src/app/api/{page-name}/route.ts`
4. Keep it simple — use server components by default, only add `'use client'` if the page needs interactivity (click handlers, forms, state)

Let the user know the page is available at `http://localhost:3000/{page-name}` (no restart needed — Next.js picks up new pages automatically).
