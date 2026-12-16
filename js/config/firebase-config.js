// From Firebase console → Project settings → Your apps → Web app → Config.
export const firebaseConfig = {
  apiKey: 'AIzaSyD2Fs71Kgs5ZBqOn6_-RyU3obQiv4wXEwY',
  authDomain: 'christmas-party-e54d1.firebaseapp.com',
  databaseURL: 'https://christmas-party-e54d1-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'christmas-party-e54d1',
  storageBucket: 'christmas-party-e54d1.firebasestorage.app',
  messagingSenderId: '1079320916561',
  appId: '1:1079320916561:web:a9579c99333880e7a57e70',
};

export const isFirebaseConfigured = Boolean(firebaseConfig.databaseURL);
