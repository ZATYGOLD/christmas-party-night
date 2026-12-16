// Paste the config from Firebase console → Project settings → Your apps → Web app.
export const firebaseConfig = {
  apiKey: '',
  authDomain: '',
  databaseURL: '',
  projectId: '',
  appId: '',
};

export const isFirebaseConfigured = Boolean(firebaseConfig.databaseURL);
