export function normalize(text = '') {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\b(the|a|an)\b/g, '')
    .replace(/\s+/g, '');
}

export function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const current = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = current;
    }
  }
  return row[b.length];
}

const tolerance = (length) => (length >= 10 ? 2 : length >= 5 ? 1 : 0);

export function isMatch(guess, answers) {
  const normalizedGuess = normalize(guess);
  if (!normalizedGuess) return false;
  return answers.some((answer) => {
    const normalizedAnswer = normalize(answer);
    return distance(normalizedGuess, normalizedAnswer) <= tolerance(normalizedAnswer.length);
  });
}
