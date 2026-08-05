// =========================================================
// AWS Photos — Authentication (Cognito User Pool + Identity Pool)
// Uses AWS SDK v2 — no Amplify
// =========================================================
const poolData = {
  UserPoolId: 'eu-north-1_twXlq6qhO',
  ClientId: '26o48t23ti3lga2gnmlq6nfehs'
};

let userPool = null;
if (typeof AmazonCognitoIdentity !== 'undefined') {
  userPool = new AmazonCognitoIdentity.CognitoUserPool(poolData);
}

// ---------------------------------------------------------
// Global AWS credential Promise
// Any module can `await window.awsCredentialsReady` to
// guarantee that AWS.config.credentials are refreshed and
// valid before making S3/DynamoDB/etc calls.
// ---------------------------------------------------------
let _resolveCredentials;
let _rejectCredentials;

// Last Identity-Pool credential error (if any). Cleared on success.
// app.js renders a banner from this so S3 failures are visible.
window.awsCredentialError = null;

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
// Idempotent credential guard.
// Self-heals the "AWS.config.credentials === null" problem:
//  - if credentials already exist, resolves immediately;
//  - otherwise reconfigures from the cached id token.
// Descendants of every S3 operation should await this.
// ---------------------------------------------------------
function ensureCredentials() {
  // Already fully configured with a resolved identityId.
  if (
    typeof AWS !== 'undefined' &&
    AWS.config &&
    AWS.config.credentials &&
    AWS.config.credentials.identityId &&
    AWS.config.credentials.accessKeyId
  ) {
    console.log('[Auth] ensureCredentials() — credentials already present:', AWS.config.credentials.identityId);
    return Promise.resolve(AWS.config.credentials);
  }

  const token = localStorage.getItem('aws_token');
  if (!token) {
    const err = new Error('[Auth] ensureCredentials() — no stored id_token; not authenticated.');
    console.error('[Auth]', err.message);
    return Promise.reject(err);
  }

  console.log('[Auth] ensureCredentials() — restoring credentials from cached id_token…');
  return configureAWSCredentials(token);
}
window.ensureCredentials = ensureCredentials;

// ---------------------------------------------------------
// Core auth functions
// ---------------------------------------------------------
function register(name, email, password, callback) {
  localStorage.setItem('aws_user_name', name);
  const attributeList = [
    new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'email', Value: email }),
    new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'name', Value: name })
  ];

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

      if (typeof AWS === 'undefined') {
        console.log('[Auth] AWS SDK not loaded on this page — skipping S3 credential refresh for now');
        callback(null, session);
        return;
      }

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

  // Reset the credentials Promise so no stale awaits resolve
  window.awsCredentialsReady = new Promise((resolve, reject) => {
    _resolveCredentials = resolve;
    _rejectCredentials = reject;
  });

  console.log('[Auth] User logged out — credentials invalidated');
  window.location.href = 'login.html';
}

function isAuthenticated() {
  return !!localStorage.getItem('aws_token');
}

// ---------------------------------------------------------
// Profile helpers — read / edit Cognito user attributes.
// Used by the Profile page (profile.html) to show the real
// logged-in user's name + email and to let them rename.
// ---------------------------------------------------------

/** Returns the CognitoUser for the logged-in user (or null). */
function getCognitoUser() {
  if (typeof AmazonCognitoIdentity === 'undefined' || !userPool) return null;
  const current = userPool.getCurrentUser();
  if (current) return current;
  const email = localStorage.getItem('aws_user');
  if (email) {
    return new AmazonCognitoIdentity.CognitoUser({ Username: email, Pool: userPool });
  }
  return null;
}

/**
 * Fetches the logged-in user's Cognito attributes (name + email).
 * Falls back to localStorage if the Cognito SDK/session is unavailable.
 */
function getUserProfile(callback) {
  const user = getCognitoUser();

  if (!user) {
    callback(null, {
      name: localStorage.getItem('aws_user_name') || '',
      email: localStorage.getItem('aws_user') || ''
    });
    return;
  }

  user.getSession((sessionErr) => {
    if (sessionErr) {
      console.error('[Auth] getUserProfile() — no valid session:', sessionErr);
      callback(null, {
        name: localStorage.getItem('aws_user_name') || '',
        email: localStorage.getItem('aws_user') || ''
      });
      return;
    }
    user.getUserAttributes((err, attributes) => {
      if (err) {
        console.error('[Auth] getUserProfile() — getUserAttributes failed:', err);
        callback(err, null);
        return;
      }
      const map = {};
      (attributes || []).forEach((a) => { map[a.getName()] = a.getValue(); });
      const name = map.name || localStorage.getItem('aws_user_name') || '';
      const email = map.email || localStorage.getItem('aws_user') || '';
      if (name) localStorage.setItem('aws_user_name', name);
      callback(null, { name, email });
    });
  });
}

/**
 * Updates the user's display name in Cognito (UpdateUserAttributes)
 * and caches it locally. Resolves when Cognito confirms the change.
 */
function updateUserName(name) {
  return new Promise((resolve, reject) => {
    const user = getCognitoUser();
    if (!user) {
      localStorage.setItem('aws_user_name', name);
      resolve();
      return;
    }
    user.getSession((sessionErr) => {
      if (sessionErr) { reject(sessionErr); return; }
      const attr = new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'name', Value: name });
      user.updateAttributes([attr], (err) => {
        if (err) {
          console.error('[Auth] updateUserName() — updateAttributes failed:', err);
          reject(err);
          return;
        }
        localStorage.setItem('aws_user_name', name);
        resolve();
      });
    });
  });
}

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
        window.awsCredentialError = err;
        _rejectCredentials(err);
        reject(err);
      } else {
        console.log('[Auth] ✅ credentials.refresh() SUCCESS');
        console.log('[Auth]   Identity ID:', AWS.config.credentials.identityId);
        console.log('[Auth]   Access Key (first 10):', (AWS.config.credentials.accessKeyId || '').substring(0, 10) + '…');
        console.log('[Auth]   Credentials expire at:', AWS.config.credentials.expireTime);
        window.awsCredentialError = null;
        _resolveCredentials();
        resolve();
      }
    });
  });
}

// ---------------------------------------------------------
// Debug helper — run getAWSStatus() in the browser console
// to verify the full Cognito → Identity Pool → S3 chain.
// ---------------------------------------------------------
window.getAWSStatus = function () {
  const status = {
    timestamp: new Date().toISOString(),
    awsSdkLoaded: typeof AWS !== 'undefined',
    cognitoSdkLoaded: typeof AmazonCognitoIdentity !== 'undefined',
    loggedIn: !!localStorage.getItem('aws_token'),
    user: localStorage.getItem('aws_user') || null,
    region: typeof AWS !== 'undefined' ? AWS.config.region : null,
    credentials: null,
    credentialError: window.awsCredentialError
      ? { code: window.awsCredentialError.code, message: window.awsCredentialError.message }
      : null,
    bucket: typeof PhotoStore !== 'undefined' ? PhotoStore.S3_BUCKET : null,
    lastPhotoStoreError: typeof PhotoStore !== 'undefined' ? PhotoStore.getLastError() : null
  };

  if (typeof AWS !== 'undefined' && AWS.config.credentials) {
    const c = AWS.config.credentials;
    status.credentials = {
      type: c.constructor.name,
      identityId: c.identityId || null,
      hasAccessKeyId: !!c.accessKeyId,
      accessKeyPrefix: c.accessKeyId ? c.accessKeyId.substring(0, 4) + '…' : null,
      expiresAt: c.expireTime ? c.expireTime.toISOString() : null
    };
  }

  console.table(status);
  console.log('[getAWSStatus] Raw object:', status);
  return status;
};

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
      console.error(
        '[Auth] 🔎 If this is IdentityPoolConfiguration/ProviderNotEnabled, the Identity Pool does not have',
        'cognito-idp.eu-north-1.amazonaws.com/eu-north-1_twXlq6qhO enabled as an authentication provider',
        'in the AWS console.\n',
        err
      );
      // Auto-logout only for clearly-expired sessions.
      if (err.code === 'NotAuthorizedException' || (err.message && err.message.toLowerCase().includes('expired'))) {
        console.warn('[Auth] Session expired or invalid, redirecting to login.');
        localStorage.removeItem('aws_token');
        localStorage.removeItem('aws_user');
        window.location.href = 'login.html?expired=true';
      } else if (err.code === 'ResourceNotFoundException') {
        console.error('[Auth] ❌ Identity Pool not found. Check the IdentityPoolId is correct for eu-north-1.');
      } else if (err.code === 'InvalidIdentityPoolConfigurationException' || err.code === 'InvalidParameterException') {
        console.error('[Auth] ❌ Identity Pool misconfigured. In the Cognito console, open the Identity Pool and add your User Pool (eu-north-1_twXlq6qhO + client 26o48t23ti3lga2gnmlq6nfehs) as an authentication provider, and attach a role with an Identity-Pool trust relationship.');
      } else if (err.code === 'NotAuthorizedException') {
        console.error('[Auth] ❌ Credentials rejected. Verify the Identity Pool auth role trust relationship grants sts:AssumeRoleWithWebIdentity for cognito-identity.amazonaws.com.');
      } else if (err.code === 'NetworkError' || (err.message && err.message.includes('CORS'))) {
        console.error('[Auth] ❌ CORS/network issue reaching AWS. Ensure the S3 bucket has CORS enabled for your GitHub Pages origin.');
      }
    });
  }
} else {
  console.log('[Auth] No existing session found (or AWS SDK not loaded)');
}

// ---------------------------------------------------------
// One-shot diagnostic for the browser console. Run:
//   await window.runAWSDiagnose()
// ---------------------------------------------------------
window.runAWSDiagnose = async function () {
  const out = {
    awsSdk: typeof AWS !== 'undefined' ? AWS.VERSION : 'MISSING',
    cognitoSdk: typeof AmazonCognitoIdentity !== 'undefined' ? 'loaded' : 'MISSING',
    storedToken: localStorage.getItem('aws_token') ? 'present' : 'MISSING',
    storedUser: localStorage.getItem('aws_user') || 'MISSING',
    region: AWS.config ? AWS.config.region : 'not configured',
    credentials: AWS.config ? (AWS.config.credentials ? 'SET' : 'NULL') : 'AWS not loaded'
  };
  console.table(out);
  if (AWS.config && !AWS.config.credentials) {
    console.warn('[Diagnose] AWS.config.credentials is NULL. Attempting ensureCredentials()…');
    return window.ensureCredentials()
      .then((c) => {
        console.log('[Diagnose] ✅ Credentials resolved:', c.identityId, '| AKID', (c.accessKeyId || '').slice(0, 10) + '…');
        return { ok: true, identityId: c.identityId };
      })
      .catch((e) => {
        console.error('[Diagnose] ❌ ensureCredentials() failed:', e);
        return { ok: false, error: e.code || e.message };
      });
  }
  return Promise.resolve({ ok: true, identityId: AWS.config.credentials.identityId });
};
// Global hook to redirect unauthenticated users
// document.addEventListener('DOMContentLoaded', () => {
//   const isAuthPage = ['login.html', 'register.html', 'verify.html'].some(p => window.location.pathname.endsWith(p));
//   if (!isAuthPage && !isAuthenticated()) {
//     // Redirect to login
//     // window.location.href = 'login.html';
//   }
// });
