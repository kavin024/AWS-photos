const poolData = {
  UserPoolId: 'eu-north-1_XXXXXXX', // REPLACE_ME
  ClientId: 'xxxxxxxxxxxxxxxxxxxxxxxxxx' // REPLACE_ME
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
      // Save token for API calls
      localStorage.setItem('aws_token', session.getIdToken().getJwtToken());
      localStorage.setItem('aws_user', email);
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

// Global hook to redirect unauthenticated users
// document.addEventListener('DOMContentLoaded', () => {
//   const isAuthPage = ['login.html', 'register.html', 'verify.html'].some(p => window.location.pathname.endsWith(p));
//   if (!isAuthPage && !isAuthenticated()) {
//     // Redirect to login
//     // window.location.href = 'login.html';
//   }
// });
