# Vibe-Coded App Template

A starting point for building apps with AI coding tools.

## Create your app

Open Claude Code and paste this (replace `my-app` with your app name, lowercase with hyphens — e.g. my-crm, pet-finder, invoice-tracker):

> Create a repo from the stoda-ai/template-full-webapp GitHub template called vibe-coded-my-app. Clone it and cd into it. Bootstrap: remove .planning/, TODO.md, and .github/workflows/template-setup.yml. Copy .env.example to .env. Update the app name in package.json, app.json, src/app/layout.tsx, and src/app/page.tsx. Commit that. Then start the app with `docker compose up dev`. When it's running at localhost:3000, ask me what I want to build. Do all of this without asking me any questions.

## Just tell Claude what you want

You don't need to know how to code. Just describe what you want in plain English and Claude will build it. Here are some examples of things you can say:

**Adding features:**
- "Add a page where users can create and manage todo lists"
- "I need a contact form that saves submissions to the database"
- "Build a dashboard that shows a chart of signups over time"

**Changing how things look:**
- "Make the homepage look more professional with a hero section"
- "Change the color scheme to dark blue and white"
- "Add a navigation bar with links to Home, About, and Settings"

**Working with data:**
- "Add a database table for blog posts with a title, body, and publish date"
- "Create an API that returns a list of all users"
- "I need a page that shows data from the database in a table"

**Connecting to other services:**
- "Add a button that sends an email using the Resend API" (Claude will ask you for the API key)
- "Connect to the Stripe API so users can make payments"
- "Add an endpoint that calls the OpenAI API to summarize text"

**Fixing problems:**
- "The app won't start" — Claude will diagnose and fix it
- "The page is showing an error" — paste or screenshot the error and Claude will investigate
- "The form submits but nothing shows up in the database" — Claude will trace the issue

### Tips

- **Be specific about what you want.** "Add a page that lists products with their name, price, and a buy button" works better than "add an e-commerce feature."
- **Start small and iterate.** Get a basic version working first, then ask Claude to improve it.
- **Use slash commands for common tasks.** Type `/stoda:add-page` instead of explaining from scratch that you want a new page.
- **Paste errors directly.** If something breaks, copy the error message into the chat — Claude will fix it.
- **You can say "undo that."** If you don't like a change, just tell Claude and it will revert it.

## What's included

- **Next.js** web application with TypeScript and Tailwind CSS
- **PostgreSQL** database with Prisma ORM
- **Docker Compose** for one-command local development
- **Authentication** middleware (activates when deployed behind Cloudflare)
- **Health check** endpoint at `/api/health`

## Claude skills

If you're using Claude Code, these slash commands are available:

| Command | What it does |
|---|---|
| `/stoda:bootstrap` | Create a new project from this template |
| `/stoda:start` | Start the app |
| `/stoda:stop` | Stop the app |
| `/stoda:restart` | Restart everything fresh |
| `/stoda:add-secret` | Add an API key or secret to your app |
| `/stoda:db-reset` | Reset the database to a clean state |
| `/stoda:db-model` | Add a new database model |
| `/stoda:status` | Check if everything is running |
| `/stoda:logs` | Show recent app logs |
| `/stoda:deploy-check` | Verify your app is ready for deployment |
| `/stoda:add-page` | Add a new page |
| `/stoda:add-api` | Add a new API endpoint |

## Project structure

```
src/
  app/                  ← Pages and API routes
    api/health/         ← Health check (do not remove)
  lib/
    prisma.ts           ← Database connection
  middleware.ts         ← Authentication
prisma/
  schema.prisma         ← Database models
  seed.ts               ← Seed data
docker-compose.yml      ← Local development setup
Dockerfile              ← Production container
```

## Need to deploy?

When your app is ready, the deployment infrastructure handles everything:
containers, database, networking, secrets, and ongoing maintenance.
