import { h } from '../core/dom.js';
import { AVATARS, MAX_NAME_LENGTH } from '../config/constants.js';
import { AvatarPicker } from './AvatarPicker.js';
import { Field } from './Field.js';

// onAdd({ name, avatar }) may return an error message.
export function AddPlayerForm({ onAdd }) {
  let avatar = AVATARS[AVATARS.length - 1];
  const nameInput = h('input', { class: 'input', placeholder: 'e.g. Grandpa', maxLength: MAX_NAME_LENGTH, autocomplete: 'off' });
  const feedback = h('p', { class: 'answer-input__feedback' });

  const submit = async (event) => {
    event.preventDefault();
    const name = nameInput.value.trim();
    if (!name) {
      feedback.textContent = 'Enter a name.';
      return;
    }
    const error = await onAdd({ name, avatar });
    feedback.textContent = error ?? '';
    if (!error) nameInput.value = '';
  };

  return h('details', { class: 'add-player' },
    h('summary', { class: 'add-player__summary' }, '📵 Add a player without a phone'),
    h('form', { class: 'stack add-player__form', onsubmit: submit },
      h('p', { class: 'muted small' }, 'They play along out loud. Your phone shows buttons to vote and answer for them.'),
      Field({ label: 'Name', control: nameInput }),
      Field({
        as: 'div',
        label: 'Avatar',
        control: AvatarPicker({ avatars: AVATARS, selected: avatar, onSelect: (value) => { avatar = value; } }),
      }),
      feedback,
      h('button', { class: 'btn btn--secondary', type: 'submit' }, '➕ Add player'),
    ),
  );
}
