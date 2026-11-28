# Contributing

Thank you for looking under the hood. UBT is a one-person project, so a few rules keep it manageable.

## Bugs

Open an issue with the bug-report template. The one thing that saves the most time: the exact steps, what you expected, what happened, and whether it reproduces on the web app, the Android app, or both. Never paste real health data; make the example up.

## Changes

- Open an issue first for anything beyond a small fix, so the direction is agreed before the work.
- Keep the stance of the app: it tracks and shows; it does not interpret, recommend or gamify.
- `npm run build` must pass (it type-checks). No `any` in new code, no `@ts-nocheck`.
- One pull request per change. Describe what changed and why; link the issue.
- Calculations live in `src/engine/`. If you change a formula, say where it comes from and add the reference to the README's attribution section.
- Any change to what is stored needs a migration for existing records (`src/data/migrations.ts`) and a note in the pull request.

## Sign-off (DCO)

By adding `Signed-off-by: Your Name <you@example.com>` to each commit (`git commit -s`) you certify the [Developer Certificate of Origin](https://developercertificate.org/): that you wrote the change or have the right to submit it under the MIT license.

## Code style

TypeScript, no semicolons, single quotes, two-space indent, as the existing files. Short comments that say why, not what.
