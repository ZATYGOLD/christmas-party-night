# 🎄 Christmas Party Night

A Christmas drinking-game night for 2–12 adults, made to pass the time (no scores, no winners). The host creates a room, guests scan a QR code and play on their phones, and a TV view shows everything on the big screen. Guests without phones can play too.

Sips, never shots. Any drink counts.

## Games

| Game | Type | How it works |
| --- | --- | --- |
| 🎁 Naughty List | 🎉 Group | Everyone votes on "Who is most likely to…" (you can vote for yourself). Most votes drinks 1 per vote, up to 3. |
| 🏇 Reindeer Race | 🎉 Group | Everyone bets 1–5 sips on one of 4 reindeer. The odds (one 1× favorite, two 2×, one 3× long shot) are reshuffled every race. The course is 60 steps long (about 45 seconds) and scrolls with the pack; a mini-map shows the whole race. Every turn each reindeer runs 0–3 steps and may hit a 🍬 candy cane (+3), 🧊 ice (−2), ❄️ snowdrift (stuck) or 🎁 present (+4 or −2). Each player gets one 🚀 boost (+4, 1-in-5 backfire for −2) and one ☃️ snowball to throw at the leader (−3, 1-in-4 miss). Losers drink their bet; winners hand out their bet × the odds. |
| 📋 Survey Says | 👥 Teams | Each board opens with a face-off: after a 3-2-1 countdown, the first team to hit the big 🔔 buzzer wins control (the TV shows who buzzed and by how much). Two teams guess the top 5 answers (1 vs 1 with 2 players). 3 strikes and the other team can steal the board. Losers drink 2, plus 1 per strike. |
| 🧝 Who's the Elf? | 🙋 Individual | Everyone gets the secret word except the Elf (2 Elves at 8+ players). Say one-word clues while secretly tapping who you suspect: the 🤔 sus meter on the TV fills up live. Then vote. A caught Elf drinks 3 unless they guess the word. **With 2 players** it's a duel: one of you might be the Elf, or nobody is. |
| 🎰 Santa's Roulette | 🙋 Individual | Anyone taps Spin: a reel lands on someone (everyone gets picked before anyone is picked twice), then a twist card flips: drink, pick a buddy, gift your sips, Rudolph's Revenge, coin flip, Elf Challenge, Truth or Drink, make a house rule, the Grinch steals the rules… Everyone has one 🛡️ shield per night: when a bad twist lands on you, you have 7 seconds to block it and bounce it to someone random. |
| ⭐ Catch the Star | 🏆 Winner | **No drinks, one winner.** Wait for the star, then tap your phone as fast as you can. The fastest tap wins the round, tapping early knocks you out of that round, and decoys like 🎄 or 🔔 flash first to catch jumpy fingers. The first to 3 stars is crowned champion. |
| 🎨 Draw, Act or Do | 🙋 Individual | Spin the wheel: draw on your phone (it appears live on everyone's screen), act it out, or complete a challenge in 60 seconds. If nobody guesses a drawing or acting in time, it's a ⚡ steal: everyone else gets 10 seconds of rapid guessing, and whoever steals it hands out 3 sips. |

## Running the games

- **Host remote:** the host's phone has one Next button pinned to the bottom in every game (reveal votes, start the race, next board, spin…). When the game is waiting on players it shows what it's waiting for.
- **Last call:** votes and answers get a 30-second limit, so one distracted person can't stall the game. The host can turn it off in the lobby or with the ⏱ switch on the remote.
- **Instant replays:** after each round the TV plays a 3-second replay of the key moment: Naughty List bars filling up, the drawing redrawn line by line, the race replayed at top speed, the Elf getting stamped CAUGHT, and so on.
- **Arrivals:** when someone joins, the TV shows “🎅 Holly has arrived!”

## Live reactions

During every game, phones show a reaction bar (😂 🍺 🎉 😱 👏 ❤️). Tap one and it floats up with your name on every phone and the TV.

## Guest-written prompts

Any guest can tap **✍️ Prompts** at the top of their phone to write their own **"Who is most likely to…"** prompts and **truth questions**. The TV lobby reminds people where the button is. They're mixed into Naughty List and Santa's Roulette's Truth or Drink. Inside jokes welcome.

## Sound and animations

Festive sounds are generated in the browser (no files to download): sleigh bells when a game starts, ticking reels and wheels, dings for right answers, buzzers for strikes, a glug when someone has to drink. Sound is on by default on the TV and the host's phone; any phone can turn it on or off with the **Sound** switch at the top of the screen. Browsers need one tap on the page before they'll play sound. The look includes falling snow, a twinkling light garland and emoji bursts on big moments (turned off automatically if the device asks for reduced motion).

## TV view

In the lobby the host taps **📺 Open TV view** (or opens `…/?room=CODE&view=screen` on any laptop or smart TV browser). The TV follows every game live: prompts, the Survey Says board, the roulette reel, live drawings, who has voted or answered and who drinks, plus the join QR code, house rules and everyone at the party in a sidebar. Secret cards and drawing prompts never appear on the TV. It's the best way to include people playing without phones.

## Mixed groups

- **Join any time.** Tap **➕ Invite** on any game screen to show the QR code. Newcomers jump straight into Naughty List and Santa's Roulette, get added to the smaller Survey Says team and the end of the Draw, Act or Do turn order, and are dealt into the next round of Who's the Elf?.
- **Players without phones.** In the lobby the host taps **📵 Add a player without a phone**. They can be voted for and picked like anyone else. During games the host's phone shows a **Players without phones** card: ask them out loud, then tap their vote or answer for them. For secret cards (Who's the Elf?, Draw, Act or Do prompts) the host passes their phone over. Phone-free performers draw on paper.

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
- **Room data** lives at `rooms/{CODE}` in Firebase: `players`, `settings`, `game` (public state), `secrets` (per-player hidden info), `inputs` (votes and answers), `rules` (house rules), `prompts` (guest-written prompts) and `drawing`.
- **Games** extend `Game`. The static `setup()` builds the starting state; `render(view)` builds the current phase, using `view.slot()` for parts that update live; `hostUpdate()` runs only on the host's phone and advances the game with `transition()`.
- **The host's phone runs the game.** Keep it open (the screen is kept awake automatically). Other phones only send votes, answers and drawings.
- No build step: plain ES modules, served as-is by GitHub Pages.
