---
allowed-tools: Bash(docker *), Read, Grep, Glob
---
Verify the app is ready for deployment.

Run through this checklist and report results:

1. **Health endpoint exists**: Check that `src/app/api/health/route.ts` exists and returns `{ status: 'ok' }`
2. **No hardcoded secrets**: Search the codebase for common patterns that suggest hardcoded secrets (API keys, passwords, connection strings in source files). Ignore `.env.example`, `.env`, and `docker-compose.yml`.
3. **Environment variables documented**: Every `process.env.` reference in the codebase should have a corresponding entry in `.env.example`
4. **Prisma schema valid**: Check that `prisma/schema.prisma` exists and has at least one model
5. **Dockerfile exists**: Verify the Dockerfile is present and hasn't been accidentally modified
6. **No localhost references**: Search for hardcoded `localhost` or `127.0.0.1` in source files (excluding config files and docker-compose.yml)
7. **Docker build works**: Run `docker build -t deploy-check .` to verify the container builds successfully. Remove the test image after.

Report each check as passed/failed with a brief explanation. If anything fails, explain what needs to be fixed.
