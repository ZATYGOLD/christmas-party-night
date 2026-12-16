import qrcode from '../vendor/qrcode.mjs';
import { h } from '../core/dom.js';

export function QrCode({ text, label = 'Scan to join' }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  return h('img', { class: 'qr', src: qr.createDataURL(8, 2), alt: label });
}
