# ☁️ AWS Photos

A **serverless photo-management web app**. Users sign up, verify their email, log in, upload photos, browse a gallery, download the originals, delete them, and watch their storage fill up — all backed by **AWS Cognito** and **Amazon S3**, served for free from **GitHub Pages**.

> 🚀 **Live demo:** https://kavin024.github.io/AWS-photos
>
> ⚠️ The demo uses the author's real AWS resources. If you build your own copy, you will create your **own** User Pool, Identity Pool and S3 bucket (instructions below).

---

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [How the app is structured](#how-the-app-is-structured)
- [Prerequisites](#prerequisites)
- [Step 1 — Create the Cognito User Pool](#step-1--create-the-cognito-user-pool)
- [Step 2 — Create the Identity Pool](#step-2--create-the-identity-pool)
- [Step 3 — IAM role: trust + permissions](#step-3--iam-role-trust--permissions)
- [Step 4 — Create the S3 bucket + CORS](#step-4--create-the-s3-bucket--cors)
- [Step 5 — Configure the code](#step-5--configure-the-code)
- [Step 6 — Deploy to GitHub Pages](#step-6--deploy-to-github-pages)
- [How it works (code walkthrough)](#how-it-works-code-walkthrough)
- [Usage walkthrough](#usage-walkthrough)
- [Troubleshooting](#troubleshooting)
- [Security notes](#security-notes)
- [Screenshots you should add](#screenshots-you-should-add)

---

## Features

| Feature | How it works |
|---|---|
| 📝 User registration | Cognito User Pool `signUp` |
| ✉️ Email verification | 6-digit code via `confirmRegistration` |
| 🔐 Login / logout | Cognito `authenticateUser` → JWT ID token |
| 🪪 Secure AWS access | Identity Pool exchanges the JWT for temporary AWS credentials |
| ⬆️ Upload photos | `S3.putObject` into `users/<user>/photos/` |
| 🖼️ Gallery | `S3.listObjectsV2` + signed URLs |
| ⬇️ Download originals | signed URL with `Content-Disposition: attachment` |
| 🗑️ Delete photos | `S3.deleteObject` / `deleteObjects` |
| 📊 Storage stats | computed live from the S3 listing |
| 👤 Editable profile name | Cognito `UpdateUserAttributes` |
| 📱 Mobile responsive | off-canvas navigation drawer + fluid layout |
| 🛡️ Error banners | visible, human-readable AWS error messages |

---

## Architecture

```
                    ┌──────────────────────────────────────────────┐
                    │               GitHub Pages (static hosting)   │
                    │   index · gallery · upload · storage · profile│
                    └──────────────────────────────────────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    │          Browser (JavaScript)      │
                    │  js/auth.js       js/photo-store.js│
                    │  js/app.js        js/aws-sdk v2    │
                    └─────────────────┬─────────────────┘
                                      │
                    ┌─────────────────┴─────────────────┐
                    ▼                                    ▼
        ┌─────────────────────┐             ┌─────────────────────┐
        │  Cognito User Pool  │             │   S3 Bucket         │
        │  (login/register)   │             │  users/<user>/photos│
        └──────────┬──────────┘             └──────────┬──────────┘
                   │  JWT ID token                      ▲
                   ▼                                    │  signed requests
        ┌─────────────────────┐                         │
        │  Cognito Identity    │─────────────────────────┘
        │  Pool (temporary     │  temporary AWS credentials
        │  credentials)        │
        └─────────────────────┘
```

**The key idea:** the browser never holds long-lived AWS keys. It logs into Cognito, gets a JWT, exchanges it at the Identity Pool for short-lived credentials, and only then talks to S3.

### File structure

```
.
├── index.html            # Dashboard (storage usage, recent uploads)
├── gallery.html          # All photos grid
├── upload.html           # Drag & drop upload + upload list
├── storage.html          # Storage analytics
├── profile.html          # Account + editable display name
├── login.html            # Sign in
├── register.html         # Create account
├── verify.html           # Email verification
├── css/
│   └── style.css         # All styling (incl. responsive breakpoints)
├── js/
│   ├── auth.js           # Cognito auth + Identity Pool credentials
│   ├── photo-store.js    # All S3 operations
│   └── app.js            # Rendering, upload/download, profile, mobile nav
├── assets/
└── docs/screenshots/     # README screenshots live here
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vanilla HTML, CSS, JavaScript (no framework) |
| AWS SDK | `aws-sdk` v2 (browser build) |
| Cognito SDK | `amazon-cognito-identity-js` v6 |
| Auth | Amazon Cognito User Pool |
| Credentials | Amazon Cognito Identity Pool |
| Storage | Amazon S3 (private bucket, signed URLs) |
| Hosting | GitHub Pages (free static hosting) |
| Build step | **None** — upload the files as-is |

---

## Prerequisites

- An **AWS account** (the services used are free-tier friendly for a small demo)
- A **GitHub account**
- **Git** installed locally (or use the GitHub web editor)

> You do **not** need a backend server, Node.js, or any build tooling.

---

## Step 1 — Create the Cognito User Pool

1. Open the AWS console → **Cognito** → **User Pools** → **Create user pool**.
2. **Sign-in options:** tick **Email** (let Cognito create the username from the email).
3. **Password policy:** default is fine.
4. **Verification:** keep **Email** as the verification method (the app sends a 6-digit code).
5. Leave the rest at defaults and **Create** the pool.
6. Note down the **User Pool ID** (e.g. `eu-north-1_XXXXXXXXX`).

### Create an App Client
1. Inside your user pool → **App integration** → **App clients** → **Create app client**.
2. Set a name (e.g. `photos-web`).
3. **Do NOT generate a client secret** — browser apps cannot keep secrets.
4. **Create**, then copy the **App client ID** (e.g. `abcdefghijklmnopqrstuvwxyz`).

> ⚠️ Because there is no client secret, the client ID is fine to embed in frontend code.

---

## Step 2 — Create the Identity Pool

The Identity Pool exchanges the Cognito JWT for **temporary AWS credentials** that S3 accepts.

1. AWS console → **Cognito** → **Identity pools** → **Create identity pool**.
2. **User pool** — toggle it on and enter:
   - **User pool ID** (from Step 1)
   - **App client ID** (from Step 1)
3. **Authenticated access:** you can choose "Create a new IAM role" (Step 3 then uses that role).
4. Unauthenticated identities: **disabled** (this app requires login).
5. **Create** and note the **Identity pool ID** (e.g. `eu-north-1:aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee`).

> If this step is skipped (User Pool not linked), you will see `InvalidIdentityPoolConfigurationException` errors at runtime.

---

## Step 3 — IAM role: trust + permissions

Two things must be true for the auth role used by the Identity Pool.

### 3a. Trust relationship
The role must allow Cognito to assume it on behalf of an authenticated user:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "cognito-identity.amazonaws.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "cognito-identity.amazonaws.com:aud": "<IDENTITY_POOL_ID>"
        },
        "ForAnyValue:StringLike": {
          "cognito-identity.amazonaws.com:amr": "authenticated"
        }
      }
    }
  ]
}
```

### 3b. S3 permissions policy
Attach an inline policy granting access **only to this bucket**:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:ListBucket"],
      "Resource": "arn:aws:s3:::<BUCKET_NAME>"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::<BUCKET_NAME>/users/*"
    }
  ]
}
```

> If the policy or trust relationship is wrong you will see `AccessDenied` / `NotAuthorizedException` at runtime.

---

## Step 4 — Create the S3 bucket + CORS

1. AWS console → **S3** → **Create bucket**.
2. Name it (e.g. `my-photos-bucket`).
   - ⚠️ **Bucket names cannot contain underscores** — only lowercase letters, numbers, dots and hyphens.
3. Region: use the same region as your pools (recommended).
4. **Block all public access: ON** — users only ever get signed URLs, so the bucket stays private.
5. **Create bucket**.

### CORS configuration
Browser JavaScript **requires** CORS on the bucket for `PUT`/`DELETE` uploads.

Bucket → **Permissions** → **CORS** → paste:

```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["GET", "PUT", "DELETE", "HEAD", "POST"],
    "AllowedOrigins": ["https://<YOUR_GITHUB_USERNAME>.github.io"],
    "ExposeHeaders": ["ETag"]
  }
]
```

> If CORS is missing, uploads fail with a browser console CORS error even though the AWS side is fine.

---

## Step 5 — Configure the code

Open the two config spots and replace the `<...>` placeholders with **your** values.

### `js/auth.js`
```js
const poolData = {
  UserPoolId: '<USER_POOL_ID>',      // e.g. eu-north-1_twXlq6qhO
  ClientId: '<APP_CLIENT_ID>'        // e.g. 26o48t23ti3lga2gnmlq6nfehs
};
```
and inside `configureAWSCredentials()`:
```js
AWS.config.region = '<REGION>';      // e.g. eu-north-1

AWS.config.credentials = new AWS.CognitoIdentityCredentials({
  IdentityPoolId: '<IDENTITY_POOL_ID>',   // e.g. eu-north-1:8b86f94a-...
  Logins: {
    'cognito-idp.<REGION>.amazonaws.com/<USER_POOL_ID>': idToken
  }
});
```

### `js/photo-store.js`
```js
const S3_BUCKET = '<BUCKET_NAME>';   // e.g. my-photos-bucket
region: '<REGION>',                  // same region as above
```

| Constant | File | Description |
|---|---|---|
| `UserPoolId` | `js/auth.js` | Cognito User Pool ID |
| `ClientId` | `js/auth.js` | Cognito app client ID |
| `IdentityPoolId` | `js/auth.js` | Cognito Identity Pool ID |
| `region` | `js/auth.js`, `js/photo-store.js` | AWS region (e.g. `eu-north-1`) |
| `S3_BUCKET` | `js/photo-store.js` | Your S3 bucket name |
| `Logins` key | `js/auth.js` | `cognito-idp.<region>.amazonaws.com/<user-pool-id>` |

---

## Step 6 — Deploy to GitHub Pages

1. Create a GitHub repo (e.g. `AWS-photos`).
2. Upload / push all files in this folder (keep the `js/`, `css/`, `*.html` structure at the root).
3. Repo → **Settings** → **Pages**.
4. **Source:** Deploy from a branch → `main` → `/ (root)` → **Save**.
5. Wait a minute for the build, then open `https://<username>.github.io/<repo>/`.

---

## How it works (code walkthrough)

### Authentication — `js/auth.js`
1. `register()` / `confirmRegistration()` create the account and verify the email.
2. `login()` calls Cognito `authenticateUser`, then stores the JWT ID token.
3. `configureAWSCredentials()` builds `AWS.CognitoIdentityCredentials` with a `Logins` entry so the Identity Pool knows **which user** the token belongs to.
4. `credentials.refresh()` exchanges the JWT for temporary keys. On success the global `window.awsCredentialsReady` Promise resolves.
5. `ensureCredentials()` self-heals: if credentials are already valid it resolves instantly, otherwise it reconfigures from the cached token.

### S3 — `js/photo-store.js`
Every function first awaits credentials (`getS3()`), then:
- `getAll()` → `listObjectsV2` + a signed `getObject` URL per photo
- `add(file)` → `putObject` with key `users/<user>/photos/<timestamp>_<filename>`
- `remove(id)` → `deleteObject`
- `clear()` → list + `deleteObjects`
- `getDownloadUrl(id)` → signed URL with `Content-Disposition: attachment`
- `getStats()` → size/count/largest/average computed from the listing

### UI — `js/app.js`
Renders galleries and upload lists, binds storage stats, wires the dropzone, download buttons, profile editing and the mobile drawer. On load it awaits `ensureCredentials()` and shows a **visible error banner** if AWS is misconfigured.

### Debug helpers
Open the browser console (F12) on any page:
```js
getAWSStatus();          // shows SDK loaded?, credentials, identityId, region, bucket, errors
await PhotoStore.diagnose();  // tests that S3 + the bucket are actually reachable
```

---

## Usage walkthrough

1. **Register** — open `register.html`, enter name/email/password → a 6-digit code is emailed to you. *(screenshot: `docs/screenshots/register.png`)*
2. **Verify** — `verify.html`, paste the code → redirected to login. *(screenshot: `docs/screenshots/verify.png`)*
3. **Login** — `login.html`. *(screenshot: `docs/screenshots/login.png`)*
4. **Dashboard** — `index.html` shows your storage ring + recent uploads. *(screenshot: `docs/screenshots/dashboard.png`)*
5. **Upload** — drag & drop or browse on `upload.html`; files go straight to S3. *(screenshot: `docs/screenshots/upload.png`)*
6. **Gallery** — `gallery.html` lists every photo with a ↓ download button. *(screenshot: `docs/screenshots/gallery.png`)*
7. **Storage** — `storage.html` shows live usage stats. *(screenshot: `docs/screenshots/storage.png`)*
8. **Profile** — `profile.html` shows the logged-in user and lets you **edit the display name** (persisted to Cognito). *(screenshot: `docs/screenshots/profile.png`)*
9. **Mobile** — resize the browser or open on a phone → use the ☰ drawer to navigate. *(screenshot: `docs/screenshots/mobile-nav.jpeg`)*

---

## Troubleshooting

If something doesn't work, first run `getAWSStatus()` in the console — it tells you where the chain breaks.

| Symptom | Likely cause | Fix |
|---|---|---|
| `AWS.config.credentials` is `null` | Not logged in, or session expired | Log in again; `ensureCredentials()` should then restore credentials |
| Upload fails with `NoSuchBucket` | Wrong bucket name | Check `S3_BUCKET` in `js/photo-store.js`. **Remember: no underscores in bucket names!** |
| `AccessDenied` / `NotAuthorizedException` | IAM role permissions or trust relationship | Review Step 3 (S3 policy + `sts:AssumeRoleWithWebIdentity`) |
| `InvalidIdentityPoolConfigurationException` / `InvalidParameterException` | Identity Pool not linked to the User Pool | In the Identity Pool, add your User Pool + app client as an auth provider (Step 2) |
| Browser console CORS error | S3 bucket CORS missing/wrong origin | Update the CORS JSON (Step 4) to your exact `.github.io` origin |
| Upload hangs with no status | Credentials never resolved | Run `getAWSStatus()`; check the Identity Pool / token; `getS3()` has a 15-second timeout and then shows a banner |
| `PhotoStore is not defined` | A JavaScript error earlier in the page | Open the console; look for a syntax error such as leftover Git merge markers `<<<<<<<` / `=======` / `>>>>>>>` |

**Common pitfall we hit in development:** a Git merge left conflict markers inside `js/photo-store.js`, which is invalid JavaScript and silently broke every page. If a page loads blank, grep the files for `<<<<<<<`.

---

## Security notes

- **Never** put AWS secret keys (IAM user access keys) in the frontend. All access uses short-lived credentials from Cognito Identity Pools.
- The S3 bucket should have **public access blocked**; photos are only reachable via temporary signed URLs.
- The Cognito ID token has a lifetime (default ~1 hour); after that, the user logs in again or the session is refreshed.
- Signed download URLs expire (1 hour) so they can't be shared forever.
- The User Pool ID, app client ID and Identity Pool ID are not secrets — they are required in any browser-based Cognito app.

---

## Screenshots you should add

Drop PNG/JPEG images into **`docs/screenshots/`** with these exact filenames. The README already references them; GitHub will render them automatically once the files exist.

**App pages:**
| File | Shows |
|---|---|
| `docs/screenshots/login.png` | Login page |
| `docs/screenshots/register.png` | Create-account page |
| `docs/screenshots/verify.png` | Email verification page |
| `docs/screenshots/dashboard.png` | Dashboard with storage ring |
| `docs/screenshots/gallery.png` | Photo gallery grid |
| `docs/screenshots/upload.png` | Upload page (drag & drop) |
| `docs/screenshots/storage.png` | Storage analytics page |
| `docs/screenshots/profile.png` | Profile page (editable name) |
| `docs/screenshots/mobile-nav.jpeg` | *(optional)* Mobile view with nav drawer open |

**AWS console:**
| File | Shows |
|---|---|
| `docs/screenshots/cognito-user-pool.png` | Cognito User Pool overview (pool ID visible) |
| `docs/screenshots/cognito-app-client.png` | App client ID |
| `docs/screenshots/identity-pool.png` | Identity Pool overview (pool ID visible) |
| `docs/screenshots/auth-providers.png` | Identity Pool → User Pool authentication provider |
| `docs/screenshots/iam-trust.png` | IAM role trust relationship |
| `docs/screenshots/iam-policy.png` | IAM role S3 permissions policy |
| `docs/screenshots/s3-bucket.png` | S3 bucket list |
| `docs/screenshots/s3-cors.png` | S3 bucket CORS configuration |

---

*Built with ❤️ using vanilla JavaScript, AWS Cognito + S3, and GitHub Pages.*
