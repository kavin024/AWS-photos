// =========================================================
// AWS Photos — shared app behavior
// Loaded on every page (index, profile, upload, storage), after photo-store.js
// =========================================================

document.addEventListener('DOMContentLoaded', async () => {
  highlightActiveNavItem();
  applyUserChrome(); // greeting + topbar avatar from cached user name
  initMobileNav();

  // Phase 0: guarantee AWS Identity Pool credentials exist BEFORE any render.
  // If this fails (Identity Pool misconfigured, expired token, etc.) we show a
  // visible banner instead of a silently-empty gallery.
  try {
    if (typeof window.ensureCredentials === 'function') {
      await window.ensureCredentials();
    }
  } catch (e) {
    console.error('[App] ❌ ensureCredentials() failed — S3 features disabled:', e);
    showAwsErrorBanner(e);
  }
  
  // Need to wait slightly for AWS config if on slow connection?
  // auth.js is synchronous, but we can wrap render calls to avoid throwing errors if AWS isn't ready
  let initError = null;
  try {
    await renderBoundStats();
    await renderGallery();
    await renderUploadList();
  } catch(e) {
    console.log("App initialization deferred, might not be logged in:", e);
    initError = e;
  }

  renderErrorBanner(initError);
  initDownloadButtons();
  initDropzone();
  initDangerZone();
  initProfilePage();
});

// =========================================================
// Profile page — reflects the logged-in user and lets them
// edit their display name (persisted to Cognito).
// =========================================================
function deriveNameFromEmail(email) {
  if (!email) return '';
  const part = String(email).split('@')[0] || '';
  return part.replace(/[._-]+/g, ' ').split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Best available display name: Cognito cache first, else email prefix. */
function getDisplayName() {
  const cached = localStorage.getItem('aws_user_name');
  if (cached) return cached;
  return deriveNameFromEmail(localStorage.getItem('aws_user') || '') || 'there';
}

/** Fills the greeting name + topbar avatar on every page. */
function applyUserChrome() {
  const name = getDisplayName();
  const greeting = document.getElementById('greeting-name');
  if (greeting) greeting.textContent = name;
  const topAvatar = document.querySelector('.topbar .avatar');
  if (topAvatar) topAvatar.textContent = name.trim().charAt(0).toUpperCase() || 'U';
}

async function initProfilePage() {
  const nameInput = document.getElementById('profile-name-input');
  if (!nameInput) return; // not the profile page

  const emailInput = document.getElementById('profile-email-input');
  const displayNameEl = document.getElementById('profile-display-name');
  const displayEmailEl = document.getElementById('profile-display-email');
  const avatar = document.querySelector('.profile-avatar');
  const saveBtn = document.getElementById('save-name-btn');
  const cancelBtn = document.getElementById('cancel-name-btn');
  const editBtn = document.getElementById('edit-name-btn');

  let email = localStorage.getItem('aws_user') || '';
  let displayName = getDisplayName();

  // Prefer fresh Cognito attributes when the SDK is available.
  if (typeof getUserProfile === 'function') {
    try {
      const profile = await getUserProfile();
      if (profile.name) displayName = profile.name;
      if (profile.email) email = profile.email;
    } catch (e) {
      console.warn('[App] getUserProfile() failed — using cached user:', e);
    }
  }

  displayName = displayName || deriveNameFromEmail(email) || 'User';
  const initial = displayName.trim().charAt(0).toUpperCase() || 'U';

  displayNameEl.textContent = displayName;
  displayEmailEl.textContent = email;
  if (avatar) avatar.textContent = initial;
  if (nameInput) nameInput.value = displayName;
  if (emailInput) emailInput.value = email;

  // Topbar avatar (present on every page) reflects the user.
  const topAvatar = document.querySelector('.topbar .avatar');
  if (topAvatar) topAvatar.textContent = initial;

  function applyName(value) {
    if (displayNameEl) displayNameEl.textContent = value;
    if (avatar) avatar.textContent = value.trim().charAt(0).toUpperCase() || 'U';
  }

  if (editBtn) {
    editBtn.addEventListener('click', () => {
      nameInput.focus();
      nameInput.select();
      document.querySelector('.profile-grid')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      nameInput.value = displayName;
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener('click', async () => {
      const newName = nameInput.value.trim();
      if (!newName) {
        alert('Name cannot be empty.');
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving...';
      try {
        if (typeof updateUserName === 'function') {
          await updateUserName(newName);
        } else {
          localStorage.setItem('aws_user_name', newName);
        }
        displayName = newName;
        applyName(newName);
        applyUserChrome();
        saveBtn.textContent = 'Saved ✓';
        setTimeout(() => { saveBtn.textContent = 'Save changes'; saveBtn.disabled = false; }, 1500);
      } catch (err) {
        console.error('[App] Failed to update name:', err);
        alert('Failed to update name:\n' + (err.message || err));
        saveBtn.textContent = 'Save changes';
        saveBtn.disabled = false;
      }
    });
  }
}

// =========================================================
// Mobile navigation — hamburger in the topbar slides the
// sidebar in as an off-canvas drawer on small screens.
// =========================================================
function initMobileNav() {
  const topbar = document.querySelector('.topbar');
  const sidebar = document.querySelector('.sidebar');
  if (!topbar || !sidebar) return;

  const toggle = document.createElement('button');
  toggle.className = 'menu-toggle';
  toggle.type = 'button';
  toggle.setAttribute('aria-label', 'Toggle navigation');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/></svg>';
  topbar.insertBefore(toggle, topbar.firstChild);

  const backdrop = document.createElement('div');
  backdrop.className = 'nav-backdrop';

  function setNav(open) {
    document.body.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    if (open) document.body.appendChild(backdrop);
    else backdrop.remove();
  }

  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    setNav(!document.body.classList.contains('nav-open'));
  });
  backdrop.addEventListener('click', () => setNav(false));
  sidebar.addEventListener('click', (e) => {
    if (e.target.closest('a')) setNav(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setNav(false);
  });
}

// =========================================================
// Download — a signed S3 URL with Content-Disposition:
// attachment redirects the browser into a direct download.
// Event delegation so it works for gallery cards + upload rows.
// =========================================================
function initDownloadButtons() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.photo-download, .row-download');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const id = btn.getAttribute('data-photo-id');
    if (id) downloadPhoto(id);
  });
}

async function downloadPhoto(id) {
  try {
    if (typeof PhotoStore === 'undefined') return;
    const url = await PhotoStore.getDownloadUrl(id);
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (err) {
    console.error('[Upload] download failed:', err);
    alert('Download failed:\n' + (err.message || err));
  }
}

// =========================================================
// Error banner — surfaces AWS credential / S3 problems
// directly on the page instead of only in the console.
// =========================================================
function renderErrorBanner(initError) {
  let err = initError || (typeof PhotoStore !== 'undefined' ? PhotoStore.getLastError() : null)
         || window.awsCredentialError;
  if (!err) return;

  const msg = humanizeError(err);
  const banner = document.createElement('div');
  banner.className = 'app-banner';
  banner.innerHTML = `
    <div class="app-banner-icon">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
    </div>
    <div class="app-banner-body">
      <strong>AWS connection problem</strong>
      <span>${escapeHTML(msg)}</span>
    </div>
    <button class="app-banner-close" title="Dismiss" aria-label="Dismiss">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
    </button>`;

  banner.querySelector('.app-banner-close').addEventListener('click', () => banner.remove());
  document.querySelector('main')?.prepend(banner);
}

function humanizeError(err) {
  const code = err && err.code;
  const message = (err && err.message) || String(err);
  if (code === 'NoSuchBucket') {
    return `S3 bucket "${(typeof PhotoStore !== 'undefined' ? PhotoStore.S3_BUCKET : '?')}" was not found. Check the bucket name in AWS console.`;
  }
  if (code === 'NoSuchKey') {
    return 'A photo on S3 could not be found. It may have been deleted.';
  }
  if (code === 'AccessDenied' || code === 'Forbidden') {
    return 'Access denied. Verify the Identity Pool role has s3:ListBucket/GetObject/PutObject/DeleteObject on the bucket.';
  }
  if (code === 'ResourceNotFoundException') {
    return 'Identity Pool not found. Check the IdentityPoolId in js/auth.js.';
  }
  if (code === 'InvalidIdentityPoolConfigurationException' || code === 'InvalidParameterException') {
    return 'Identity Pool is not linked to the User Pool. In Cognito Identity Pools, add your User Pool as an authentication provider.';
  }
  if (code === 'NotAuthorizedException') {
    return 'Credentials rejected. Check the Identity Pool role trust relationship (sts:AssumeRoleWithWebIdentity).';
  }
  if (message.toLowerCase().includes('cors')) {
    return 'CORS blocked by AWS. Add a CORS policy on the S3 bucket allowing your GitHub Pages origin (GET/PUT/DELETE/HEAD).';
  }
  if (message.includes('Timed out')) {
    return 'Timed out waiting for AWS credentials. Open the browser console and run getAWSStatus().';
  }
  if (message.includes('credentials is null') || message.includes('missing accessKeyId')) {
    return 'AWS credentials did not load. Run getAWSStatus() in the console for diagnostics.';
  }
  return (message || 'Unknown AWS error') + (code ? ` (${code})` : '');
}

/**
 * Injects a visible, dismissible banner when AWS credentials/S3 are broken so
 * the user isn't left staring at an empty gallery with no explanation.
 */
function showAwsErrorBanner(err) {
  const code = err && err.code ? err.code : (err && err.message ? err.message : 'UnknownError');
  const hint =
    code === 'InvalidIdentityPoolConfigurationException' ||
    code === 'ResourceNotFoundException' ||
    code === 'ProviderNotEnabledException'
      ? 'Your Cognito Identity Pool is not configured to trust this User Pool. Enable "Cognito" under Authentication providers in the Identity Pool console.'
      : code === 'AccessDeniedException' || code === 'NotAuthorizedException'
      ? 'Your IAM role is not granting S3 access to the kaveen_photos bucket. Check the role policy and bucket policy.'
      : code === 'NotAuthorizedException'
      ? 'Your session has expired. Sign in again.'
      : code === 'ExpiredTokenException'
      ? 'Your session has expired. Sign in again.'
      : 'Fix the AWS Identity Pool / IAM / S3 CORS configuration, then refresh.';

  const banner = document.createElement('div');
  banner.style.cssText =
    'position:fixed;top:0;left:0;right:0;z-index:9999;background:#7f1d1d;color:#fecaca;' +
    'font:600 13px/1.5 Inter,sans-serif;padding:12px 20px;display:flex;align-items:center;justify-content:space-between;gap:16px;';
  banner.innerHTML =
    `<span><b>AWS error:</b> ${escapeHTML(code)} — ${escapeHTML(hint)}</span>` +
    `<button style="background:none;border:none;color:#fecaca;font-size:18px;cursor:pointer;padding:0 6px;" aria-label="Dismiss">&times;</button>`;
  banner.querySelector('button').addEventListener('click', () => banner.remove());
  document.body.prepend(banner);
}

/**
 * Marks the sidebar nav-item matching the current page as active.
 * (Pages already ship with the correct .active class server-side,
 * this just keeps things correct if a page is duplicated/renamed.)
 */
function highlightActiveNavItem() {
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.sidebar .nav-item[href]').forEach(link => {
    const href = link.getAttribute('href');
    link.classList.toggle('active', href === currentPage);
  });
}

/** Formats a byte count as a human-readable MB string, e.g. "4.39 MB". */
function formatMB(bytes) {
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

// =========================================================
// Data binding — elements marked data-bind="..." get their
// textContent (or a special attribute) filled from PhotoStore stats.
// Safe to call on any page; only touches elements that exist.
// =========================================================
async function renderBoundStats() {
  if (typeof PhotoStore === 'undefined') return;
  const stats = await PhotoStore.getStats();

  const bindings = {
    'photo-count': stats.count,
    'storage-used': formatMB(stats.usedBytes),
    'storage-remaining': formatMB(stats.remainingBytes),
    'storage-limit': formatMB(stats.limitBytes),
    'storage-used-of-limit': `${formatMB(stats.usedBytes)} / ${formatMB(stats.limitBytes)}`,
    'storage-pct': `${stats.usedPct.toFixed(1)}%`,
    'storage-pct-rounded': `${Math.round(stats.usedPct)}%`,
    'largest-photo-size': stats.largest ? formatMB(stats.largest.size) : '0.00 MB',
    'largest-photo-name': stats.largest ? stats.largest.name : '—',
    'average-photo-size': formatMB(stats.averageBytes),
    'breakdown-used-caption': `Used — ${formatMB(stats.usedBytes)}`,
    'breakdown-free-caption': `Free — ${formatMB(stats.remainingBytes)}`
  };

  Object.entries(bindings).forEach(([key, value]) => {
    document.querySelectorAll(`[data-bind="${key}"]`).forEach(el => {
      el.textContent = value;
    });
  });

  // Width-based elements (progress bars) use data-bind-width instead of text.
  document.querySelectorAll('[data-bind-width="storage-pct"]').forEach(el => {
    el.style.width = `${Math.min(stats.usedPct, 100)}%`;
  });

  // SVG progress rings: data-bind-ring marks the circle, we compute
  // the stroke-dashoffset from the current usage percentage.
  document.querySelectorAll('circle[data-bind-ring]').forEach(circle => {
    const radius = parseFloat(circle.getAttribute('r'));
    const circumference = 2 * Math.PI * radius;
    const pct = Math.min(Math.max(stats.usedPct, 0), 100);
    const offset = circumference * (1 - pct / 100);
    circle.setAttribute('stroke-dasharray', circumference.toFixed(1));
    circle.setAttribute('stroke-dashoffset', offset.toFixed(1));
  });
}

// =========================================================
// Gallery rendering — fills any [data-gallery] grid with cards
// built from PhotoStore data. The attribute value controls which
// markup style to use (matches the existing page designs).
// =========================================================
async function renderGallery() {
  if (typeof PhotoStore === 'undefined') return;
  const grid = document.querySelector('[data-gallery]');
  if (!grid) return;

  const variant = grid.getAttribute('data-gallery') || 'upload';
  const allPhotos = await PhotoStore.getAll();
  const photos = allPhotos.slice().sort((a, b) => new Date(b.dateUploaded || 0) - new Date(a.dateUploaded || 0));

  grid.innerHTML = photos.map(photo => galleryCardHTML(photo, variant)).join('');
}

const DOWNLOAD_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';

function downloadButtonHTML(photo) {
  return `<button class="photo-download" data-photo-id="${photo.id}" title="Download" aria-label="Download ${escapeHTML(photo.name)}">${DOWNLOAD_ICON}</button>`;
}

function galleryCardHTML(photo, variant) {
  const safeName = escapeHTML(photo.name);
  const dl = downloadButtonHTML(photo);

  if (variant === 'dashboard') {
    return `
      <div class="photo-card" data-photo-id="${photo.id}">
        <img src="${photo.url}" alt="${safeName}">
        <div class="photo-overlay"></div>
        <div class="photo-fav">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/></svg>
        </div>
        ${dl}
        <div class="photo-meta">${safeName}</div>
      </div>`;
  }

  if (variant === 'storage') {
    return `
      <div class="photo-card" data-photo-id="${photo.id}">
        <img src="${photo.url}" alt="${safeName}">
        <div class="photo-overlay"></div>
        ${dl}
        <div class="photo-meta">${safeName} · ${formatMB(photo.size)}</div>
      </div>`;
  }

  // 'upload' variant (default)
  return `
    <div class="photo-card" data-photo-id="${photo.id}">
      <img src="${photo.url}" alt="${safeName}">
      <div class="photo-overlay"></div>
      ${dl}
      <div class="photo-meta">${safeName}</div>
    </div>`;
}

// =========================================================
// Upload list rendering (upload.html) — shows every stored photo
// as a "done" row.
// =========================================================
async function renderUploadList() {
  if (typeof PhotoStore === 'undefined') return;
  const list = document.querySelector('[data-upload-list]');
  if (!list) return;

  const allPhotos = await PhotoStore.getAll();
  const photos = allPhotos.slice().sort((a, b) => new Date(b.dateUploaded || 0) - new Date(a.dateUploaded || 0));
  
  list.innerHTML = photos.map(photo => uploadRowHTML(photo)).join('');
  initFileCancelButtons();
}

function uploadRowHTML(photo) {
  const safeName = escapeHTML(photo.name);
  return `
    <div class="upload-row" data-photo-id="${photo.id}">
      <div class="file-thumb"><img src="${photo.url}" alt="${safeName}"></div>
      <div class="file-info">
        <div class="file-name">${safeName}</div>
        <div class="progress-track"><div class="progress-fill done" style="width:100%"></div></div>
      </div>
      <button class="row-action row-download" data-photo-id="${photo.id}" title="Download" aria-label="Download ${safeName}">${DOWNLOAD_ICON}</button>
      <div class="file-status done">Done · ${formatMB(photo.size)}</div>
      <div class="file-cancel" title="Remove">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
      </div>
    </div>`;
}

function escapeHTML(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// =========================================================
// Upload page: click-to-browse + drag & drop on the dropzone,
// uploaded straight into S3 via PhotoStore.
// =========================================================
function initDropzone() {
  const dropzone = document.querySelector('.dropzone');
  if (!dropzone) return;

  const fileInput = dropzone.querySelector('input[type="file"]');
  const browseBtn = dropzone.querySelector('.btn-primary');

  fileInput?.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  browseBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput?.click();
  });

  dropzone.addEventListener('click', () => fileInput?.click());

  ['dragenter', 'dragover'].forEach(evt =>
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.add('dragover');
    })
  );

  ['dragleave', 'drop'].forEach(evt =>
    dropzone.addEventListener(evt, (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
    })
  );

  dropzone.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files?.length) handleFileSelection(files);
  });

  fileInput?.addEventListener('change', (e) => {
    if (e.target.files?.length) handleFileSelection(e.target.files);
    fileInput.value = ''; // allow re-selecting the same file later
  });
}

/**
 * Persists newly picked files into PhotoStore
 * and re-renders whatever gallery/list/stat UI is on the current page.
 */
async function handleFileSelection(fileList) {
  if (typeof PhotoStore === 'undefined') return;

  // Change upload button text temporarily to indicate loading
  const uploadBtn = document.querySelector('.dropzone .btn-primary');
  const originalText = uploadBtn ? uploadBtn.textContent : null;
  if (uploadBtn) uploadBtn.textContent = 'Uploading...';

  try {
    for (const file of Array.from(fileList)) {
      await PhotoStore.add(file);
    }
  } catch(err) {
    console.error("Failed to upload file(s):", err);
    alert("Error uploading file: " + err.message + "\n\nCode: " + (err.code || 'Unknown') + "\nRequest ID: " + (err.requestId || 'N/A'));
  } finally {
    if (uploadBtn && originalText) uploadBtn.textContent = originalText;
  }

  await renderBoundStats();
  await renderGallery();
  await renderUploadList();
}

/**
 * Profile page: "Delete account" wipes PhotoStore 
 * so the whole app resets back to zero photos.
 */
function initDangerZone() {
  const deleteBtn = document.querySelector('.danger-row .btn-danger');
  if (!deleteBtn || typeof PhotoStore === 'undefined') return;

  deleteBtn.addEventListener('click', async () => {
    const confirmed = confirm(
      'Delete your account? This clears every photo from S3 and cannot be undone.'
    );
    if (!confirmed) return;
    
    deleteBtn.textContent = 'Deleting...';
    await PhotoStore.clear();
    deleteBtn.textContent = 'Delete account';
    
    await renderBoundStats();
    await renderGallery();
    await renderUploadList();
  });
}

/**
 * Clicking the "x" on an upload row removes that photo from
 * PhotoStore and re-renders affected UI.
 */
function initFileCancelButtons() {
  document.querySelectorAll('.upload-row .file-cancel').forEach(btn => {
    // Avoid double-binding
    if(btn.dataset.bound) return;
    btn.dataset.bound = true;
    
    btn.addEventListener('click', async () => {
      const row = btn.closest('.upload-row');
      const id = row?.getAttribute('data-photo-id');
      if (id && typeof PhotoStore !== 'undefined') {
        row.style.opacity = '0.5'; // Visual cue that deletion is in progress
        await PhotoStore.remove(id);
        await renderBoundStats();
        await renderGallery();
        await renderUploadList();
      } else {
        row?.remove();
      }
    });
  });
}
