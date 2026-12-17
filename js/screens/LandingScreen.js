import { Screen } from '../core/Screen.js';
import { h } from '../core/dom.js';
import { session } from '../core/session.js';
import { RoomError, isValidCode, normalizeCode } from '../core/room.js';
import { AVATARS, MAX_NAME_LENGTH } from '../config/constants.js';
import { AvatarPicker } from '../components/AvatarPicker.js';
import { Button } from '../components/Button.js';
import { Card } from '../components/Card.js';
import { Field } from '../components/Field.js';
import { Notice } from '../components/Notice.js';

const Ornament = ({ color, size, drop, delay }) => h('span', {
  class: 'ornament',
  style: `--color: ${color}; --size: ${size}px; --drop: ${drop}px; --delay: ${delay}s`,
}, h('span', { class: 'ornament__cap' }));

export class LandingScreen extends Screen {
  mount() {
    const saved = session.get();
    this.form = {
      name: saved.name ?? '',
      avatar: saved.avatar ?? AVATARS[0],
      code: this.props.code ?? '',
    };
    this.busy = false;

    this.noticeSlot = h('div', {}, this.props.notice && Notice(this.props.notice));
    this.joinButton = Button({ label: '🎉 Join the Party', onClick: () => this.submit('join') });
    this.hostButton = Button({ label: '🎅 Host a New Party', variant: 'secondary', onClick: () => this.submit('host') });

    this.render(
      h('header', { class: 'hero' },
        h('div', { class: 'hero__ornaments', 'aria-hidden': 'true' },
          Ornament({ color: 'var(--red)', size: 46, drop: 44, delay: 0 }),
          Ornament({ color: 'var(--aqua)', size: 62, drop: 26, delay: -1.6 }),
          Ornament({ color: 'var(--gold)', size: 40, drop: 58, delay: -3.1 }),
        ),
        h('h1', { class: 'title' }, 'Christmas Party Night'),
        h('p', { class: 'muted' }, 'Five party games for a merry night in. Phones optional, sips mandatory.'),
      ),
      Card({ as: 'form', onsubmit: (event) => { event.preventDefault(); this.submit('join'); } },
        Field({ label: 'Your name', control: this.renderNameInput() }),
        Field({
          as: 'div',
          label: 'Pick your avatar',
          control: AvatarPicker({
            avatars: AVATARS,
            selected: this.form.avatar,
            onSelect: (avatar) => { this.form.avatar = avatar; },
          }),
        }),
        Field({ label: 'Room code', control: this.renderCodeInput() }),
        this.noticeSlot,
        this.joinButton,
      ),
      h('div', { class: 'divider' }, 'or'),
      this.hostButton,
    );
  }

  renderNameInput() {
    return h('input', {
      class: 'input',
      value: this.form.name,
      placeholder: 'e.g. Holly',
      maxLength: MAX_NAME_LENGTH,
      autocomplete: 'nickname',
      oninput: (event) => { this.form.name = event.target.value; },
    });
  }

  renderCodeInput() {
    return h('input', {
      class: 'input input--code',
      value: this.form.code,
      placeholder: 'ABCD',
      autocomplete: 'off',
      autocapitalize: 'characters',
      oninput: (event) => {
        this.form.code = normalizeCode(event.target.value);
        event.target.value = this.form.code;
      },
    });
  }

  showNotice(message) {
    this.noticeSlot.replaceChildren(Notice({ message }));
  }

  setBusy(busy) {
    this.busy = busy;
    this.joinButton.disabled = busy;
    this.hostButton.disabled = busy;
  }

  async submit(mode) {
    if (this.busy) return;

    const name = this.form.name.trim();
    if (!name) return this.showNotice('Please enter your name.');
    if (mode === 'join' && !isValidCode(this.form.code)) return this.showNotice('Enter the 4-letter room code.');

    this.setBusy(true);
    try {
      const profile = { name, avatar: this.form.avatar };
      if (mode === 'host') await this.app.host(profile);
      else await this.app.join(this.form.code, profile);
    } catch (error) {
      this.setBusy(false);
      if (error instanceof RoomError) return this.showNotice(error.message);
      console.error(error);
      this.showNotice('Something went wrong. Check your connection and try again.');
    }
  }
}
