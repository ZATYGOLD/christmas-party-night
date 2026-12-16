import { Screen } from '../core/Screen.js';
import { h } from '../core/dom.js';
import { Card } from '../components/Card.js';

export class SetupScreen extends Screen {
  mount() {
    this.render(
      h('header', { class: 'hero' }, h('h1', { class: 'title' }, 'Almost ready 🎄')),
      Card({},
        h('p', {}, 'The game needs a free Firebase database so everyone’s phones can play together.'),
        h('p', { class: 'muted' },
          'Paste your Firebase settings into ', h('code', {}, 'js/config/firebase-config.js'),
          ', then reload. The README has step-by-step setup.',
        ),
      ),
    );
  }
}
