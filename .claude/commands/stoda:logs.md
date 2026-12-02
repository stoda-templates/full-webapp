---
allowed-tools: Bash(docker *)
---
Show recent app logs.

Run `docker compose logs dev --tail=50` to show the last 50 lines of the dev container logs.

If the user mentions a specific error or issue, look through the logs for relevant error messages and explain what they mean in plain English.

Common things to look for:
- "ECONNREFUSED" → database isn't ready yet, suggest waiting or restarting
- "Module not found" → a package needs to be installed, suggest restarting
- "PRISMA" errors → usually a schema issue, check prisma/schema.prisma
- Port conflicts → another app is using port 3000
