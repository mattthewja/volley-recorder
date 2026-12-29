# Coding-agent handoff
This document preserves the initial R01 handoff. For work after the M2 prototype, start with the [implementation plan](IMPLEMENTATION_PLAN.md) and the [post-R01 decisions](DECISIONS.md#post-r01-match-workspace). They supersede the original restriction on durable entry history.

You are implementing Volley Recorder, a small offline desktop volleyball statistics recorder for one real team. Read README, REQUIREMENTS, STATISTICAL_SPECIFICATION, SOURCE_COMPARISON, DECISIONS, ARCHITECTURE, UI_SPECIFICATION, IMPLEMENTATION_PLAN and END_USER_VALIDATION before editing. These ten Markdown files are the R01 baseline, not application code.

## Instructions
1. Inspect the actual repository, if any, and existing instructions; preserve existing work. Do not assume a repository currently exists. Establish a small plan mapped to M1–M5 and requirements IDs.
2. Reconcile existing implementation with the approved baseline if applicable. Ask about material conflicts; don't replace approved functionality with your own ideas. Keep source workbooks unchanged.
3. Start with M1 then M2, not dashboard polish. Build a functional recording prototype quickly using all approved categories, test pure formulas and durable local writes. Provide a repeatable smoke-test procedure and a way for the operator to trial a real set.
4. Keep calculation code centralized and testable. Per-set aggregates = source of truth. No permanent action/rally history; no independent editable totals that violate the nine-bin attack model. Score distinct from player stats. Optional lineup/score/participation must never block basic recording.
5. Maintain documentation as you implement. Document supporting library choices, schema details, shortcuts and verified platform builds; date any deviation and cite source when methodology changes. Explicitly separate requester-approved, implementation assumptions and end-user validation. Don't silently change statistical rules.
6. Complete milestones incrementally with tests, report progress, known failures and blockers. Verify actual outputs, not merely that code exists. Ask for feedback after M2. Don't claim macOS/Windows testing absent real evidence.
7. No scope expansion: no cloud/accounts, generalized custom stats, video player, opponent-player records, historical import, multi-team admin, rules engine, predictive features or elaborate infrastructure.

## Initial execution prompt
> Read all ten baseline documents and repository instructions. Report any conflicts and your proposed M1/M2 plan with test commands and minimal scaffolding. Then implement the foundation and a usable recorder incrementally, unless blocked by an important decision. Preserve the statistical specification exactly, document any provisional choice or deviations, and include explicit acceptance evidence. Stop for review when the recorder can record and correct a real set. Do not extend the product scope without authorization.

## Handoff completion
Return implemented milestone(s), changed files, tests run and results, demonstrated workflow, unresolved operator questions, platform verification status, and next recommended milestone. This package itself authorizes no implementation in the documentation-generation turn.
