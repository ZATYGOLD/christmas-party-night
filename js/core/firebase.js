import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getDatabase } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';
import { firebaseConfig, isFirebaseConfigured } from '../config/firebase-config.js';

export {
  ref,
  get,
  set,
  push,
  update,
  remove,
  increment,
  onValue,
  onDisconnect,
  runTransaction,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js';

export const db = isFirebaseConfigured ? getDatabase(initializeApp(firebaseConfig)) : null;
