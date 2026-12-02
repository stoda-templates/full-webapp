---
allowed-tools: Bash(docker *)
---
Restart everything fresh.

Run these commands in sequence:
1. `docker compose down -v` (stops containers AND removes database data and node_modules volume)
2. `docker compose up dev` (starts fresh)

Warn the user that this will delete all data in the database. Ask for confirmation before running.

After restarting, let the user know the app is available at http://localhost:3000.
