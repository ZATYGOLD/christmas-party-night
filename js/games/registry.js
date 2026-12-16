import { NaughtyList } from './naughty-list/NaughtyList.js';
import { WhosTheElf } from './whos-the-elf/WhosTheElf.js';
import { EmojiCarols } from './emoji-carols/EmojiCarols.js';
import { SurveySays } from './survey-says/SurveySays.js';
import { SantasRoulette } from './santas-roulette/SantasRoulette.js';
import { DrawActDo } from './draw-act-do/DrawActDo.js';
import { Finale } from './finale/Finale.js';

export const GAMES = [
  { id: 'naughty-list', title: 'Naughty List', emoji: '🎁', tagline: 'Vote on who is most likely to…', Game: NaughtyList },
  { id: 'whos-the-elf', title: "Who's the Elf?", emoji: '🧝', tagline: 'Find the faker who doesn’t know the word', Game: WhosTheElf },
  { id: 'emoji-carols', title: 'Emoji Carols', emoji: '🎶', tagline: 'Guess the Christmas song from emojis', Game: EmojiCarols },
  { id: 'survey-says', title: 'Survey Says', emoji: '📋', tagline: 'Find the top answers as a team', Game: SurveySays },
  { id: 'santas-roulette', title: "Santa's Roulette", emoji: '🎰', tagline: 'Spin to pick a victim, then flip a twist', Game: SantasRoulette },
  { id: 'draw-act-do', title: 'Draw, Act or Do', emoji: '🎨', tagline: 'Spin the wheel and perform', Game: DrawActDo },
].map((game) => ({ ...game, ready: true }));

const FINALE = { id: 'finale', title: 'Final Scores', emoji: '🏆', Game: Finale, ready: true };

export const findGame = (id) => (id === FINALE.id ? FINALE : GAMES.find((game) => game.id === id) ?? null);
