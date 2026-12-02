---
allowed-tools: Bash(docker *), Bash(curl *), Read
---
Check if the app is running and healthy.

1. Run `docker compose ps` to see container status
2. If the dev container is running, try to hit the health endpoint: `curl -s http://localhost:3000/api/health`
3. Report back in plain English:
   - Are the containers running?
   - Is the app responding?
   - Is the database connected?

If something is wrong, suggest the fix:
- Containers not running → "Run `/start` to start the app"
- App not responding → "The app might still be starting up. Wait a moment and try `/status` again"
- If it's been a while → "Try `/restart` to start fresh"
