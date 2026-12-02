---
allowed-tools: Read, Edit
---
Help the user add a new database model.

Ask the user what they want to store. For example: "todos", "posts", "products", "messages".

Based on their description:

1. Add the new model to `prisma/schema.prisma` with sensible fields:
   - Always include: `id` (cuid), `createdAt` (now), `updatedAt` (updatedAt)
   - Add a relation to `User` if it makes sense (most things belong to a user)
   - Use appropriate field types (String, Int, Boolean, DateTime, etc.)

2. If adding a relation to User, update the User model to include the reverse relation.

3. If the model should have seed data, update `prisma/seed.ts` with example records using `upsert`.

4. Tell the user to restart for the changes to take effect: `docker compose restart dev`

5. Show a brief example of how to query the new model:
```ts
import { prisma } from '@/lib/prisma';

// Create
const item = await prisma.modelName.create({ data: { ... } });

// Read all
const items = await prisma.modelName.findMany();

// Read one
const item = await prisma.modelName.findUnique({ where: { id: '...' } });
```
