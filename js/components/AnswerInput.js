import { h } from '../core/dom.js';
import { MAX_ANSWER_LENGTH } from '../config/constants.js';

// onSubmit(text) may return a message to show under the input.
export function AnswerInput({ placeholder, buttonLabel = 'Send', maxLength = MAX_ANSWER_LENGTH, onSubmit }) {
  const input = h('input', {
    class: 'input',
    placeholder,
    maxLength,
    autocomplete: 'off',
    enterKeyHint: 'send',
  });
  const feedback = h('p', { class: 'answer-input__feedback', 'aria-live': 'polite' });

  const submit = async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    const message = await onSubmit(text);
    feedback.textContent = message ?? '';
    feedback.classList.remove('is-shaking');
    void feedback.offsetWidth;
    if (message) feedback.classList.add('is-shaking');
  };

  return h('form', { class: 'answer-input', onsubmit: submit },
    h('div', { class: 'answer-input__row' }, input, h('button', { class: 'btn btn--primary btn--small', type: 'submit' }, buttonLabel)),
    feedback,
  );
}
