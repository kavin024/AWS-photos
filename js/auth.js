<<<<<<< HEAD
// =========================================================
// AWS Photos — Authentication (Cognito User Pool + Identity Pool)
// Uses AWS SDK v2 — no Amplify
// =========================================================

=======
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
const poolData = {
  UserPoolId: 'eu-north-1_twXlq6qhO',
  ClientId: '26o48t23ti3lga2gnmlq6nfehs'
};

let userPool = null;
if (typeof AmazonCognitoIdentity !== 'undefined') {
  userPool = new AmazonCognitoIdentity.CognitoUserPool(poolData);
}

<<<<<<< HEAD
// ---------------------------------------------------------
// Global AWS credential Promise
// Any module can `await window.awsCredentialsReady` to
// guarantee that AWS.config.credentials are refreshed and
// valid before making S3/DynamoDB/etc calls.
// ---------------------------------------------------------
let _resolveCredentials;
let _rejectCredentials;

/**
 * Global Promise that resolves when AWS Identity Pool
 * credentials have been fully initialized and refreshed.
 * Safe to await multiple times (it's the same Promise instance
 * until a new login replaces it).
 */
window.awsCredentialsReady = new Promise((resolve, reject) => {
  _resolveCredentials = resolve;
  _rejectCredentials = reject;
});

/**
 * Convenience alias — returns the global credentials Promise.
 * Usage: `await initializeAWS();`
 */
function initializeAWS() {
  console.log('[Auth] initializeAWS() called — waiting for credentials…');
  return window.awsCredentialsReady;
}

// Expose globally so photo-store.js and app.js can call it
window.initializeAWS = initializeAWS;

// ---------------------------------------------------------
// Core auth functions
// ---------------------------------------------------------

=======
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
function register(name, email, password, callback) {
  const attributeList = [
    new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'email', Value: email }),
    new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'name', Value: name })
  ];
<<<<<<< HEAD

=======
  
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
  userPool.signUp(email, password, attributeList, null, (err, result) => {
    callback(err, result);
  });
}

function confirmRegistration(email, code, callback) {
  const user = new AmazonCognitoIdentity.CognitoUser({ Username: email, Pool: userPool });
  user.confirmRegistration(code, true, (err, result) => {
    callback(err, result);
  });
}

function login(email, password, callback) {
  const authDetails = new AmazonCognitoIdentity.AuthenticationDetails({
    Username: email,
    Password: password
  });
<<<<<<< HEAD

  const user = new AmazonCognitoIdentity.CognitoUser({ Username: email, Pool: userPool });

  console.log('[Auth] Authenticating user:', email);

  user.authenticateUser(authDetails, {
    onSuccess: (session) => {
      const idToken = session.getIdToken().getJwtToken();

      console.log('[Auth] ✅ Cognito login SUCCESS');
      console.log('[Auth] ID Token (first 40 chars):', idToken.substring(0, 40) + '…');

      // Save token for API calls
      localStorage.setItem('aws_token', idToken);
      localStorage.setItem('aws_user', email);

      // Configure + refresh credentials, THEN call back
      configureAWSCredentials(idToken)
        .then(() => {
          console.log('[Auth] ✅ Credentials ready — calling login callback');
          callback(null, session);
        })
        .catch((err) => {
          console.error('[Auth] ❌ Credential setup failed after login:', err);
          callback(err, null);
        });
    },
    onFailure: (err) => {
      console.error('[Auth] ❌ Cognito login FAILED:', err);
=======
  
  const user = new AmazonCognitoIdentity.CognitoUser({ Username: email, Pool: userPool });
  user.authenticateUser(authDetails, {
    onSuccess: (session) => {
      // Save token for API calls
      localStorage.setItem('aws_token', session.getIdToken().getJwtToken());
      localStorage.setItem('aws_user', email);
      callback(null, session);
    },
    onFailure: (err) => {
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
      callback(err, null);
    }
  });
}

function logout() {
  const user = userPool.getCurrentUser();
  if (user) {
    user.signOut();
  }
  localStorage.removeItem('aws_token');
  localStorage.removeItem('aws_user');
<<<<<<< HEAD

  // Reset the credentials Promise so no stale awaits resolve
  window.awsCredentialsReady = new Promise((resolve, reject) => {
    _resolveCredentials = resolve;
    _rejectCredentials = reject;
  });

  console.log('[Auth] User logged out — credentials invalidated');
=======
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
  window.location.href = 'login.html';
}

function isAuthenticated() {
  const user = userPool ? userPool.getCurrentUser() : null;
  if (!user) return false;
  return !!localStorage.getItem('aws_token');
}

<<<<<<< HEAD
// ---------------------------------------------------------
// AWS credential configuration (Identity Pool)
// Returns a Promise that resolves only AFTER
// credentials.refresh() has finished successfully.
// ---------------------------------------------------------
function configureAWSCredentials(idToken) {
  return new Promise((resolve, reject) => {
    if (typeof AWS === 'undefined') {
      const msg = 'AWS SDK not loaded — cannot configure credentials';
      console.error('[Auth] ❌', msg);
      reject(new Error(msg));
      return;
    }

    console.log('[Auth] Setting AWS.config.region = eu-north-1');
    AWS.config.region = 'eu-north-1';

    console.log('[Auth] Creating CognitoIdentityCredentials…');
    console.log('[Auth]   IdentityPoolId: eu-north-1:8b86f94a-36c1-4c20-8e93-30aab35950ae');
    console.log('[Auth]   Logins key: cognito-idp.eu-north-1.amazonaws.com/eu-north-1_twXlq6qhO');

    AWS.config.credentials = new AWS.CognitoIdentityCredentials({
      IdentityPoolId: 'eu-north-1:8b86f94a-36c1-4c20-8e93-30aab35950ae',
      Logins: {
        'cognito-idp.eu-north-1.amazonaws.com/eu-north-1_twXlq6qhO': idToken
      }
    });

    console.log('[Auth] Calling credentials.refresh()…');

    AWS.config.credentials.refresh((err) => {
      if (err) {
        console.error('[Auth] ❌ credentials.refresh() FAILED:', err);
        _rejectCredentials(err);
        reject(err);
      } else {
        console.log('[Auth] ✅ credentials.refresh() SUCCESS');
        console.log('[Auth]   Identity ID:', AWS.config.credentials.identityId);
        console.log('[Auth]   Access Key (first 10):', (AWS.config.credentials.accessKeyId || '').substring(0, 10) + '…');
        console.log('[Auth]   Credentials expire at:', AWS.config.credentials.expireTime);
        _resolveCredentials();
        resolve();
      }
    });
  });
}

// ---------------------------------------------------------
// Auto-restore credentials on page load (non-login pages)
// This fires at script-load time so credentials begin
// refreshing immediately. app.js should still await
// initializeAWS() before making S3 calls.
// ---------------------------------------------------------
if (isAuthenticated() && typeof AWS !== 'undefined') {
  const token = localStorage.getItem('aws_token');
  if (token) {
    console.log('[Auth] Found existing session — restoring credentials…');
    configureAWSCredentials(token).catch((err) => {
      console.error('[Auth] ❌ Auto-restore failed:', err);
    });
  }
} else {
  console.log('[Auth] No existing session found (or AWS SDK not loaded)');
}

=======
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
// Global hook to redirect unauthenticated users
// document.addEventListener('DOMContentLoaded', () => {
//   const isAuthPage = ['login.html', 'register.html', 'verify.html'].some(p => window.location.pathname.endsWith(p));
//   if (!isAuthPage && !isAuthenticated()) {
//     // Redirect to login
//     // window.location.href = 'login.html';
//   }
// });
