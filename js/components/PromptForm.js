import { h } from '../core/dom.js';
import { AnswerInput } from './AnswerInput.js';
import { MAX_PROMPT_LENGTH } from '../config/constants.js';

export function PromptForm({ onAdd }) {
  const field = (type, label, placeholder) => h('div', { class: 'field' },
    h('span', { class: 'field__label' }, label),
    AnswerInput({
      placeholder,
      buttonLabel: 'Add',
      maxLength: MAX_PROMPT_LENGTH,
      onSubmit: async (text) => (await onAdd(type, text)) ?? 'Added! Got another?',
    }),
  );

  return h('div', { class: 'stack prompt-form' },
    h('p', { class: 'small' }, 'These get mixed into Naughty List and the Truth or Drink cards in Santa’s Roulette. Inside jokes welcome.'),
    field('naughty', 'Who is most likely to…', 'cry at a Hallmark movie'),
    field('truth', 'Truth question', 'What’s the worst gift you’ve ever given?'),
  );
}
