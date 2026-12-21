# Contributing to GameVault

Thanks for helping improve GameVault. Bug fixes, accessibility improvements, documentation, tests, and new games are welcome.

## Find and claim work

Start with currently open, unassigned tasks:

- [Good first issues](https://github.com/Aaqibhafeezkhan/GameVault/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22good+first+issue%22) are small, clearly scoped starting points.
- [Up-for-grabs issues](https://github.com/Aaqibhafeezkhan/GameVault/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3Aup-for-grabs) are open for contributors; read each issue for expected complexity.
- [Help-wanted issues](https://github.com/Aaqibhafeezkhan/GameVault/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22help+wanted%22) are areas where maintainers are explicitly inviting help.

Before you begin, comment on the issue with a short note about the approach you plan to take. Check that it is not assigned and that no active pull request already covers it. For a substantial change or new game, wait for maintainer feedback on scope before investing heavily. If the issue is no longer available, choose another rather than duplicating work.

Keep one issue per pull request. Link the issue in the pull request description (for example, `Closes #123`) so the work and discussion stay connected.

## Before you start

- For a substantial change or a new game, open or comment on an issue first so we can agree on the approach.
- Keep changes focused and avoid unrelated refactoring.

## Set up locally

1. Install a current LTS version of Node.js and npm.
2. Fork the repository and clone your fork.
3. Install dependencies with `npm ci`.
4. Start the development server with `npm run dev`.
5. Run the unit/integration suite with `npm test`.
6. Create a production build with `npm run build`.
7. For browser interaction changes, run `npm run test:browser` when a supported browser is available.

## Making a change

- Create a descriptive branch for your change.
- Follow the existing React, JavaScript, and styled-components patterns.
- Keep each game's implementation in its own folder under `src/games/` where practical, and update game metadata or routing when required.
- Avoid adding dependencies unless they solve a clear problem.
- Do not include unrelated formatting changes, generated build output, secrets, or personal data.
- For UI changes, consider keyboard use, mobile layouts, and reduced-motion preferences.

## Pull requests

- Open a pull request against `main` and link the related issue.
- Explain what changed and why, and include screenshots for visible UI changes when useful.
- Run `npm run build` and any relevant checks before opening the PR. Mention the checks you actually ran.
- Keep the PR small enough to review and respond constructively to feedback.

By contributing, you agree that your contributions will be released under the repository's [MIT License](LICENSE).
