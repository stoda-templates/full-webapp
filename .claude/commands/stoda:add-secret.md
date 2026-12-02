---
allowed-tools: Read, Edit
---
Help the user add an API key or secret to their app.

Ask the user:
1. What is the name of the secret? (e.g., "Anthropic API key", "Stripe key")
2. What is the value?

Then do ALL of the following:
1. Determine an appropriate environment variable name (e.g., ANTHROPIC_API_KEY, STRIPE_SECRET_KEY). Use SCREAMING_SNAKE_CASE.
2. Add it to `.env.example` with a comment describing what it's for (leave the value blank in the example)
3. Add the actual value to the `.env` file (this file is gitignored — safe for secrets)
4. Tell the user they need to restart for the change to take effect: `docker compose restart dev`
5. Show them how to access it in code: `process.env.YOUR_VAR_NAME`

IMPORTANT: Never put secret values in `docker-compose.yml` — that file is tracked by git. Secrets go ONLY in the `.env` file, which is gitignored.
