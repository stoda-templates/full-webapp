---
allowed-tools: Bash(rm *), Bash(cp *), Bash(git *), Read, Write, Edit, Glob
---
Set up this project after creating it from the GitHub template.

This skill is for repos created via "Use this template" on GitHub or
`gh repo create my-app --template stoda-ai/template-full-webapp --clone`.

Ask the user:
1. What is your app called? (lowercase, hyphens — e.g. "my-crm", "invoice-tracker", "pet-finder"). The repo must be named `vibe-coded-{app-name}`.

Then do ALL of the following in order:

1. **Remove template-only files** that aren't relevant to the new project:
   - `rm -rf .planning/` (template development roadmap)
   - `rm -f TODO.md` (template backlog)
   - `rm -f .github/workflows/template-setup.yml` (one-time setup workflow)

2. **Create `.env` from `.env.example`** if it doesn't already exist. Copy the file as-is — the defaults work for local dev.

3. **Update app identity**:
   - `package.json`: set `"name"` to the app name (lowercase, hyphens)
   - `app.json`: set `"name"` to the app name
   - `src/app/layout.tsx`: update the `title` in metadata to the app name
   - `src/app/page.tsx`: update the heading to the app name

4. **Commit the changes**:
   - `git add -A`
   - `git commit -m "Set up {app-name} from vibe-coded template"`

5. **Tell the user what to do next**:
   - "Your project is ready!"
   - "Type `/stoda:start` to run your app"
