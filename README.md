# 🎄 Christmas Party Night

A phone-based Christmas party game for 5–10 adults. The host creates a room, guests scan a QR code, and everyone plays on their own phone. An optional TV view shows the room code and players on a big screen.

## Games

Every game works with **2 to 12 players**.

| Game | How it works |
| --- | --- |
| 🎁 Naughty List | Everyone votes on "Who is most likely to…" (you can vote for yourself). Most votes drinks 1 per vote (max 3); voting with the crowd earns a point. |
| 🧝 Who's the Elf? | Everyone gets the secret word except the Elf (2 Elves at 8+ players). Say one-word clues, then vote. A caught Elf gets one guess at the word. **With 2 players** it's a duel: one of you might be the Elf, or nobody is, and each player calls it. |
| 🎶 Emoji Carols | Guess the Christmas song or movie from emojis. 3 / 2 / 1 points by speed; misses drink 1; the fastest player gives 2 sips. |
| 📋 Survey Says | Two teams guess the top 5 answers (1 vs 1 with 2 players). 3 strikes and the other team can steal the bank. Losers drink 2, plus 1 per strike. |
| 🎰 Santa's Roulette | Anyone taps Spin: a reel lands on a random person (everyone gets picked before anyone is picked twice), then a twist card flips: drink, pick a buddy, gift your sips, Rudolph's Revenge, coin flip, Elf Challenge, Truth or Drink, make a house rule, the Grinch steals the rules… |
| 🎨 Draw, Act or Do | Spin the wheel: draw on your phone (it appears live on everyone's screen), act it out, or complete a challenge in 60 seconds. |
| 🏆 Final Scores | Crowns the **Head Elf** and hands out the **Lump of Coal**. |

**Drinking Mode** (host toggle in the lobby): penalties become sips instead of lost points. Sips, never shots, and any drink counts.

## TV view

In the lobby the host taps **📺 Open TV view** (or opens `…/?room=CODE&view=screen` on any laptop or smart TV browser). The TV follows every game live: prompts, emoji puzzles, the Survey Says board, live drawings, who has voted or answered, results, plus the join QR code, house rules and scoreboard in a sidebar. Secret cards and drawing prompts never appear on the TV. It's the best way to include people playing without phones.

## Mixed groups

- **Join any time.** Tap **➕ Invite** on any game screen to show the QR code. Newcomers jump straight into Naughty List and Emoji Carols, get added to the smaller Survey Says team and the end of the Draw, Act or Do turn order, and are dealt into the next round of Who's the Elf?.
- **Players without phones.** In the lobby the host taps **📵 Add a player without a phone**. They get a score and can be voted for. During games the host's phone shows a **Players without phones** card: ask them out loud, then tap their vote or answer for them. For secret cards (Who's the Elf?, Draw, Act or Do prompts) the host passes their phone over. Phone-free performers draw on paper.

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
3. Optionally, open **📺 Open TV view** on a laptop or smart TV browser so everyone can follow along.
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
  games/            Game base class, GameContext, registry, one folder per game
  vendor/           third-party code (qrcode-generator, MIT)
data/               game content (prompts, words, puzzles, boards); edit freely
database.rules.json Firebase Realtime Database security rules
```

### Conventions

- **Components** are functions that take a props object and return a DOM element.
- **Screens** extend `Screen`, render with `this.render(...)` and register cleanups with `this.onCleanup(...)`.
- **Room data** lives at `rooms/{CODE}` in Firebase: `players`, `settings`, `game` (public state), `secrets` (per-player hidden info), `inputs` (votes and answers), `rules` (house rules) and `drawing`.
- **Games** extend `Game`. The static `setup()` builds the starting state; `render(view)` builds the current phase, using `view.slot()` for parts that update live; `hostUpdate()` runs only on the host's phone and advances the game with `transition()`.
- **The host's phone runs the game.** Keep it open (the screen is kept awake automatically). Other phones only send votes, answers and drawings.
- No build step: plain ES modules, served as-is by GitHub Pages.
