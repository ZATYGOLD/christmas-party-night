export const PROMPT_TYPES = {
  naughty: 'naughty',
  truth: 'truth',
};

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export function cleanNaughtyPrompt(text) {
  const body = text
    .trim()
    .replace(/^who('?s| is)?\s+(the\s+)?most\s+likely\s+to\s+/i, '')
    .replace(/^most\s+likely\s+to\s+/i, '')
    .replace(/[?.!\s]+$/, '');
  return body.charAt(0).toLowerCase() + body.slice(1);
}

export function cleanTruth(text) {
  const body = capitalize(text.trim().replace(/[?\s]+$/, ''));
  return body ? `${body}?` : '';
}

export function guestPrompts(room, type) {
  return Object.values(room?.prompts ?? {})
    .filter((prompt) => prompt.type === type && prompt.text)
    .map((prompt) => prompt.text);
}
