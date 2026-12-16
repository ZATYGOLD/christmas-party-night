import { h } from '../core/dom.js';
import { joinUrl } from '../core/urls.js';
import { QrCode } from './QrCode.js';

export function InvitePanel({ code }) {
  return h('div', { class: 'invite-panel' },
    QrCode({ text: joinUrl(code) }),
    h('p', { class: 'muted small center' }, 'Scan to join, or enter room code ', h('strong', {}, code)),
  );
}
