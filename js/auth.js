const poolData = {
  UserPoolId: 'eu-north-1_twXlq6qhO',
  ClientId: '26o48t23ti3lga2gnmlq6nfehs'
};

let userPool = null;
if (typeof AmazonCognitoIdentity !== 'undefined') {
  userPool = new AmazonCognitoIdentity.CognitoUserPool(poolData);
}

function register(name, email, password, callback) {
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
  user.authenticateUser(authDetails, {
    onSuccess: (session) => {
      const idToken = session.getIdToken().getJwtToken();
      // Save token for API calls
      localStorage.setItem('aws_token', idToken);
      localStorage.setItem('aws_user', email);
      configureAWSCredentials(idToken);
      callback(null, session);
    },
    onFailure: (err) => {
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
  window.location.href = 'login.html';
}

function isAuthenticated() {
  const user = userPool ? userPool.getCurrentUser() : null;
  if (!user) return false;
  return !!localStorage.getItem('aws_token');
}

function configureAWSCredentials(idToken) {
  if (typeof AWS === 'undefined') return;
  AWS.config.region = 'eu-north-1';
  AWS.config.credentials = new AWS.CognitoIdentityCredentials({
    IdentityPoolId: 'eu-north-1:8b86f94a-36c1-4c20-8e93-30aab35950ae',
    Logins: {
      'cognito-idp.eu-north-1.amazonaws.com/eu-north-1_twXlq6qhO': idToken
    }
  });
  AWS.config.credentials.refresh(function(err) {
  if (err) {
    console.error('AWS credential error:', err);
  } else {
    console.log('AWS credentials loaded');
  }
});
}

// Global hook to restore AWS credentials if already logged in
if (isAuthenticated() && typeof AWS !== 'undefined') {
  const token = localStorage.getItem('aws_token');
  if (token) configureAWSCredentials(token);
}

// Global hook to redirect unauthenticated users
// document.addEventListener('DOMContentLoaded', () => {
//   const isAuthPage = ['login.html', 'register.html', 'verify.html'].some(p => window.location.pathname.endsWith(p));
//   if (!isAuthPage && !isAuthenticated()) {
//     // Redirect to login
//     // window.location.href = 'login.html';
//   }
// });
