export const GAMES = [
  {
    id: 'naughty-list',
    title: 'Naughty List',
    emoji: '🎁',
    tagline: 'Vote on who is most likely to…',
    ready: false,
  },
  {
    id: 'whos-the-elf',
    title: "Who's the Elf?",
    emoji: '🧝',
    tagline: 'Find the faker who doesn’t know the word',
    ready: false,
  },
  {
    id: 'emoji-carols',
    title: 'Emoji Carols',
    emoji: '🎶',
    tagline: 'Guess the Christmas song from emojis',
    ready: false,
  },
  {
    id: 'survey-says',
    title: 'Survey Says',
    emoji: '📋',
    tagline: 'Find the top answers as a team',
    ready: false,
  },
  {
    id: 'advent-calendar',
    title: 'Advent Calendar',
    emoji: '🗓️',
    tagline: 'Open a door for a surprise rule',
    ready: false,
  },
  {
    id: 'draw-act-do',
    title: 'Draw, Act or Do',
    emoji: '🎨',
    tagline: 'Spin the wheel and perform',
    ready: false,
  },
];

export const findGame = (id) => GAMES.find((game) => game.id === id) ?? null;
