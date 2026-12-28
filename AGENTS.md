# Agent guidance for volley-recorder

## Project conventions

Read [CONTRIBUTING.md](CONTRIBUTING.md) before making changes. It covers:

- **Commits and PR titles** — Conventional Commits (`type(scope): description`).
- **Pull request descriptions** — Keep PRs focused, use the PR template, keep all six sections, record notable changes under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
- **AI attribution** — Add a `signed by` block at the end of AI-assisted commits, PRs, issues, reviews, and comments. Human-reviewed work also needs the reviewing developer's GitHub handle.
- **Merging** — Prefer squash merges for standalone PRs; merge commits for parent PRs in stacks.

## Key files

- `CONTRIBUTING.md` — contribution policy (commits, PRs, AI attribution, merging).
- `README.md` — project overview.
- `CHANGELOG.md` — record notable changes under **Unreleased**.
- `.github/pull_request_template.md` — PR template.
- `.gitignore` — ignored paths.

## When making changes

1. Use a Conventional Commit subject for the final commit / PR title.
2. Keep PRs focused; update CHANGELOG.md under **Unreleased** for notable changes.
3. Include the `signed by` block for AI-assisted work, reviewed by a developer.
4. Leave existing commit history as it is.
5. Add missing AI attribution before pushing; do not rewrite already-published commit messages.
