## Commits and PR titles

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) for
new commit subjects, PR titles, and the final squash or merge commit subject.
Use `type(scope): description` or omit the scope as in `type: description`.
Choose a type that describes the change and write a short, imperative
description. Examples:

- `feat(theme): add a light theme`
- `fix(trial): preserve board order on resume`
- `docs: clarify how to verify a pull request`
- `test(preferences): cover the default theme`

For a breaking change, add `!` before the colon or a `BREAKING CHANGE:` footer
where a commit body is available. Explain the impact in the PR. Leave existing
commit history as it is.

## Pull request descriptions

Keep PRs focused and record notable changes under **Unreleased** in
[CHANGELOG.md](CHANGELOG.md). Use the [PR template](.github/pull_request_template.md)
and keep all six sections. Write `None` or `Not applicable` where appropriate.

| Section                        | What to include                                                                    |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| Summary                        | What changed and why.                                                              |
| Files changed                  | Key files or groups and what changed in each; skip a complete diff inventory.      |
| Verification                   | Checks run and their results; which checks were skipped and why.                   |
| Risks / rollout / blast radius | What could break, who or what is affected, and any rollout steps or prerequisites. |
| Dependencies                   | Blockers and merge order, or the parent PR and target branch for a stacked PR.     |
| AI usage                       | Which tools assisted and what they did, including review or documentation.         |

## AI attribution

Use a plain-text `signed by` block when generative AI contributes to a published
commit, PR, issue, review, or comment. This includes help with code, wording, or
the substance of feedback. Private drafts and human-only work do not need a block.
A human-written reply can omit it even if AI contributed elsewhere in the thread.
Cryptographic Git signing is separate and is not required by this policy.

A developer must review AI-assisted changes, PRs, and issues before publishing.
The developer is responsible for understanding, reviewing, and verifying the
submitted work. An agent may post a review or comment independently; in that
case, omit the developer line.

List each contributing agent by name and integration tool. For human-reviewed
work, also include the reviewing developer's GitHub handle:

```text
signed by:

-agent: <agent name> via <integration tool>
-developer: @<GitHub handle>
```

Put the block at the end of the commit message or GitHub post. On GitHub, use a
fenced code block to preserve the formatting. For PRs, put it in **AI usage**
alongside the description of what the tools helped with. Add missing attribution
before pushing; leave already-published commit messages as they are.

## Merging

Prefer squash merges for standalone PRs. Use a merge commit for a parent PR in
a stack when preserving commit IDs avoids rewriting dependent branches. After
merging the parent, verify that the child PR targets the intended branch and
shows only its own changes. Use a Conventional Commit subject either way.

Before completing a squash merge, check that the final commit message includes
attribution for all AI-assisted work being squashed. For a regular merge, keep
the original commit messages and add attribution to the merge commit only if AI
assisted with the merge itself.
