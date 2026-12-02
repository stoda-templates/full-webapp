---
allowed-tools: Bash(docker *)
---
Stop the app but keep the database running.

Run `docker compose stop dev` in the project root directory. This stops only the app container — the database stays running so data is preserved and restarts are fast.

Let the user know the database is still running and they can start again with `/start`.
