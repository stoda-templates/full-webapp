---
allowed-tools: Read, Write
---
Help the user add a new API endpoint.

Ask the user:
1. What should the endpoint do? (e.g., "list all todos", "create a new post")
2. Should it require authentication? (default: yes for write operations, no for read-only)

Then:
1. Create the route file at `src/app/api/{endpoint-name}/route.ts`
2. Include appropriate HTTP methods (GET for reading, POST for creating, PATCH for updating, DELETE for removing)
3. If it needs database access, import prisma from `@/lib/prisma`
4. If it requires auth, read the `x-user-email` header and validate
5. Always return proper JSON responses with appropriate status codes
6. Handle errors explicitly — catch them, return a clear error message

Show the user how to call the endpoint:
```ts
// From a page or component
const response = await fetch('/api/{endpoint-name}');
const data = await response.json();
```

No restart needed — Next.js picks up new API routes automatically.
