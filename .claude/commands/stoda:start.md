---
allowed-tools: Bash(docker *), Bash(cp .env*), Read
---
Start the app using Docker Compose.

Before starting, check:
1. **Docker running?** Run `docker info` — if it fails, tell the user to open Docker Desktop first.
2. **`.env` file exists?** If not, copy `.env.example` to `.env` and let the user know.
3. **Already running?** Run `docker compose ps` — if the dev container is already up, let the user know and skip starting.

Then run `docker compose up dev` in the project root directory.

After starting, let the user know:

1. The app is available at http://localhost:3000 (may take a moment to initialize)
2. Prompt them to describe what they want to build. Give a concrete example like:

   "Your app is running! Now tell me what you want to build. For example:"

   "Build me a task tracker where I can create tasks with a title and due date, mark them as done, and see a list of all my tasks sorted by due date."

   "The more detail you give, the better. What should we build?"
