import { NaughtyList } from './naughty-list/NaughtyList.js';
import { WhosTheElf } from './whos-the-elf/WhosTheElf.js';
import { SurveySays } from './survey-says/SurveySays.js';
import { SantasRoulette } from './santas-roulette/SantasRoulette.js';
import { DrawActDo } from './draw-act-do/DrawActDo.js';
import { ReindeerRace } from './reindeer-race/ReindeerRace.js';
import { CatchTheStar } from './catch-the-star/CatchTheStar.js';

export const MODES = {
  group: '🎉 Group',
  team: '👥 Teams',
  solo: '🙋 Individual',
  versus: '🏆 Winner',
};

export const GAMES = [
  { id: 'naughty-list', mode: 'group', title: 'Naughty List', emoji: '🎁', tagline: 'Everyone votes: who is most likely to…', Game: NaughtyList },
  { id: 'reindeer-race', mode: 'group', title: 'Reindeer Race', emoji: '🏇', tagline: 'Bet sips on a reindeer, then boost yours and snowball the leader', Game: ReindeerRace },
  { id: 'survey-says', mode: 'team', title: 'Survey Says', emoji: '📋', tagline: 'Two teams race to find the top answers', Game: SurveySays },
  { id: 'whos-the-elf', mode: 'solo', title: "Who's the Elf?", emoji: '🧝', tagline: 'Find the faker who doesn’t know the word', Game: WhosTheElf },
  { id: 'santas-roulette', mode: 'solo', title: "Santa's Roulette", emoji: '🎰', tagline: 'Spin to pick a victim, then flip a twist', Game: SantasRoulette },
  { id: 'catch-the-star', mode: 'versus', title: 'Catch the Star', emoji: '⭐', tagline: 'Tap the second the star appears. First to 3 stars wins. No drinks!', Game: CatchTheStar },
  { id: 'draw-act-do', mode: 'solo', title: 'Draw, Act or Do', emoji: '🎨', tagline: 'Spin the wheel and perform', Game: DrawActDo },
];

export const findGame = (id) => GAMES.find((game) => game.id === id) ?? null;
