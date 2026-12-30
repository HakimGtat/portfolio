// Google connection settings (see google/SETUP.md). Leave empty for demo mode.
// These three values identify the app to Google; they are not passwords. Still, restrict the API key
// to your app's address, as SETUP.md says.
window.CARE_CONFIG = Object.assign({
  googleClientId: '',  // ends with .apps.googleusercontent.com
  apiKey: '',          // needed by the Google file chooser
  appId: '',           // the Google Cloud project NUMBER
  scope: 'file',       // 'file' (recommended) or 'readonly' (fallback, also needs sheetId)
  sheetId: ''          // only used with scope 'readonly'
}, window.CARE_CONFIG);
