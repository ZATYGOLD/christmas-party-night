import { h } from '../core/dom.js';
import { AnswerInput } from './AnswerInput.js';
import { MAX_PROMPT_LENGTH } from '../config/constants.js';

// Lets guests write their own prompts for the games.
export function PromptForm({ onAdd }) {
  const field = (type, label, placeholder) => h('div', { class: 'field' },
    h('span', { class: 'field__label' }, label),
    AnswerInput({
      placeholder,
      buttonLabel: 'Add',
      maxLength: MAX_PROMPT_LENGTH,
      onSubmit: async (text) => {
        const error = await onAdd(type, text);
        return error ?? 'Added! 🎁 Got another?';
      },
    }),
  );

  return h('section', { class: 'card stack prompt-form' },
    h('h2', { class: 'card__title' }, '✍️ Write your own prompts'),
    h('p', { class: 'muted small' }, 'They get mixed into Naughty List and Santa’s Roulette. Inside jokes welcome!'),
    field('naughty', 'Who is most likely to…', 'e.g. cry at a Christmas movie'),
    field('truth', 'Truth question', 'e.g. What’s the worst gift you’ve given?'),
  );
}
