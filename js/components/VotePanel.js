import { h, cx } from '../core/dom.js';

export function VotePanel({ options, selectedId, onVote, disabled = false }) {
  return h('div', { class: 'vote-panel' }, options.map((option) =>
    h('button', {
      type: 'button',
      class: cx('vote-option', option.id === selectedId && 'is-selected'),
      disabled,
      onclick: () => onVote(option.id),
    },
    h('span', { class: 'vote-option__avatar' }, option.avatar),
    h('span', { class: 'vote-option__name' }, option.name)),
  ));
}

export const playerOptions = (players, meId) =>
  players.map(({ id, avatar, name }) => ({ id, avatar, name: id === meId ? `${name} (you)` : name }));
