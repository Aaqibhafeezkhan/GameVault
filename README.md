# GameVault

A browser arcade featuring classic arcade, strategy, puzzle, and word games, built as a single-page React application.

## Overview

Choose **Recently added** to put newer catalog entries first. Games added on the same date sort by title. Entries without a valid date come last. The default catalog order stays unchanged.

GameVault brings its game logic and interfaces together in one React application. Games are loaded through React's lazy-loading support, and high scores or saved state use browser local storage where supported.

## Features

- **54+ playable minigames** across arcade, puzzle, card, word, reflex, and strategy categories.
- **Self-contained game components** built with JavaScript and React.
- **Shared arcade interface** for navigation, pause controls, and score history.
- **Master volume** for game sounds, saved in the browser and separate from the mute button.
- **Recent runs view** on every game page with the last ten scores, completion dates, CSV export, and a confirmed clear action. CSV game names are protected against spreadsheet formula execution.
- **Browser-based play** without requiring a separate game engine.

## Tech stack

- React 18
- Vite
- Styled-components
- React Router DOM

## Development

Requirements: a current LTS version of Node.js and npm.

```bash
git clone https://github.com/Aaqibhafeezkhan/GameVault.git
cd GameVault
npm ci
npm run dev
```

Create a production build with:

```bash
npm run build
```

Game implementations live under `src/games/`. Follow the existing component patterns and update the relevant game metadata or routing when adding a game.

## Deployment

GameVault can be deployed to GitHub Pages using the GitHub Actions workflow in `.github/workflows/deploy.yml`.

1. Open **Settings → Pages** in the repository.
2. Set the build and deployment source to **GitHub Actions**.
3. Open **Actions → Deploy GameVault to GitHub Pages → Run workflow**, select `main`, and start the manual deployment. Pushes, pull requests, schedules, and releases do not deploy the site. After the workflow succeeds, verify the published arcade at its GitHub Pages URL.

GameVault ships a web app manifest (`public/manifest.webmanifest`) with 192x192, 512x512 and maskable icons, using relative paths so it works both at a domain root and under the `/GameVault/` Pages base. To verify the install option, open the deployed site in a Chromium-based browser and check for the install icon in the address bar (or **Install GameVault** in the browser menu); in DevTools, **Application → Manifest** shows the parsed manifest and any installability warnings. There is no service worker, so installation adds a launch identity only — the arcade itself still runs entirely in the browser.

## Contributing

Contributions are welcome, including game improvements, bug fixes, accessibility work, tests, and documentation. Start with the [contribution guide](CONTRIBUTING.md), then choose an open, unassigned task: [good first issues](https://github.com/Aaqibhafeezkhan/GameVault/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22good+first+issue%22) · [up for grabs](https://github.com/Aaqibhafeezkhan/GameVault/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3Aup-for-grabs) · [help wanted](https://github.com/Aaqibhafeezkhan/GameVault/issues?q=is%3Aissue+is%3Aopen+no%3Aassignee+label%3A%22help+wanted%22).

Before starting, comment on the issue with your intended approach so maintainers and other contributors can avoid duplicate work.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). To report a security concern, see [SECURITY.md](SECURITY.md).

## License

GameVault is licensed under the [MIT License](LICENSE).
