# 🎄 Christmas Party Night

A phone-based Christmas party game for 5–10 adults. The host creates a room, guests scan a QR code, and everyone plays on their own phone. An optional TV view shows the room code and players on a big screen.

## Games

| Game | Status |
| --- | --- |
| 🎁 Naughty List: vote on who is most likely to… | Planned |
| 🧝 Who's the Elf?: find the faker who doesn't know the word | Planned |
| 🎶 Emoji Carols: guess the Christmas song from emojis | Planned |
| 📋 Survey Says: find the top answers as a team | Planned |
| 🗓️ Advent Calendar: open a door for a surprise rule | Planned |
| 🎨 Draw, Act or Do: spin the wheel and perform | Planned |

**Drinking Mode** (host toggle): penalties become sips instead of lost points. Sips, never shots, and any drink counts.

## Setup

### 1. Create the Firebase database (free)

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and click **Create a project**. Google Analytics is not needed.
2. In the left menu, open **Build → Realtime Database** and click **Create Database**. Pick the location closest to you (e.g. Singapore), then choose **Start in locked mode**.
3. Open the **Rules** tab, replace everything with the contents of [`database.rules.json`](database.rules.json), and click **Publish**.
4. Go to **Project settings** (gear icon) → **Your apps** → click the **</>** (Web) icon. Give it any nickname and click **Register app**. You do not need Firebase Hosting.
5. Copy the values from the `firebaseConfig` it shows into [`js/config/firebase-config.js`](js/config/firebase-config.js). Make sure `databaseURL` is included; if it's missing, copy it from the top of the Realtime Database page.

Firebase web config values are safe to commit: they identify the project, and the database rules control what can be read or written.

### 2. Turn on GitHub Pages

In this repo, go to **Settings → Pages**, set **Source** to **Deploy from a branch**, pick `main` and `/ (root)`, and save. The game will be live at `https://<username>.github.io/christmas-party-night/` after a minute or two.

## How to play

1. The host opens the site and taps **Host a New Party**.
2. Guests scan the QR code (or open the site and type the 4-letter room code).
3. Optionally, open **📺 Open TV view** on a laptop or smart TV browser.
4. The host picks games from the lobby.

## Project structure

```
index.html
css/
  base.css          design tokens, layout, typography
  components.css    reusable UI components
  screens.css       screen-specific layout
js/
  app.js            app controller: routing between screens, joining and leaving rooms
  config/           Firebase config and shared constants
  core/             Firebase, room service, session, router, DOM helpers
  components/       reusable UI functions (Button, Card, PlayerList, QrCode…)
  screens/          one class per screen (Landing, Lobby, BigScreen…)
  games/            game registry; one module per game
  vendor/           third-party code (qrcode-generator, MIT)
database.rules.json Firebase Realtime Database security rules
```

### Conventions

- **Components** are functions that take a props object and return a DOM element.
- **Screens** extend `Screen`, render with `this.render(...)` and register cleanups with `this.onCleanup(...)`.
- **Room data** lives at `rooms/{CODE}` in Firebase. The host's phone is in charge of game state; other phones send answers and votes.
- No build step: plain ES modules, served as-is by GitHub Pages.
