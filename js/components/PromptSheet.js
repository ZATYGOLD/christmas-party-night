import { h } from '../core/dom.js';
import { PromptForm } from './PromptForm.js';

// Opens the "write your own prompts" form in a sheet so it stays out of the main screens.
export function openPromptSheet({ onAdd, count = 0 }) {
  let added = count;
  const counter = h('p', { class: 'muted small' });
  const updateCounter = () => {
    counter.textContent = added ? `${added} prompt${added === 1 ? '' : 's'} added by the party so far.` : 'Nobody has added any yet. Be the first!';
  };
  updateCounter();

  const close = h('button', { type: 'button', class: 'sheet__close', 'aria-label': 'Close' }, '✕');
  const dialog = h('dialog', { class: 'sheet' },
    h('div', { class: 'sheet__header' }, h('h2', { class: 'sheet__title' }, '✍️ Write your own prompts'), close),
    counter,
    PromptForm({
      onAdd: async (type, text) => {
        const error = await onAdd(type, text);
        if (!error) {
          added += 1;
          updateCounter();
        }
        return error;
      },
    }),
  );

  const dismiss = () => dialog.close();
  close.addEventListener('click', dismiss);
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dismiss();
  });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
