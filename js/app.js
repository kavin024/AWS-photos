// =========================================================
// AWS Photos — shared app behavior
// Loaded on every page (index, profile, upload, storage), after photo-store.js
// =========================================================

<<<<<<< HEAD
document.addEventListener('DOMContentLoaded', async () => {
  highlightActiveNavItem();
  
  // Need to wait slightly for AWS config if on slow connection?
  // auth.js is synchronous, but we can wrap render calls to avoid throwing errors if AWS isn't ready
  try {
    await renderBoundStats();
    await renderGallery();
    await renderUploadList();
  } catch(e) {
    console.log("App initialization deferred, might not be logged in:", e);
  }
  
=======
document.addEventListener('DOMContentLoaded', () => {
  highlightActiveNavItem();
  renderBoundStats();
  renderGallery();
  renderUploadList();
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
  initDropzone();
  initDangerZone();
});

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
<<<<<<< HEAD
async function renderBoundStats() {
  if (typeof PhotoStore === 'undefined') return;
  const stats = await PhotoStore.getStats();
=======
function renderBoundStats() {
  if (typeof PhotoStore === 'undefined') return;
  const stats = PhotoStore.getStats();
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a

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
<<<<<<< HEAD
async function renderGallery() {
=======
function renderGallery() {
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
  if (typeof PhotoStore === 'undefined') return;
  const grid = document.querySelector('[data-gallery]');
  if (!grid) return;

  const variant = grid.getAttribute('data-gallery') || 'upload';
<<<<<<< HEAD
  const allPhotos = await PhotoStore.getAll();
  const photos = allPhotos.slice().sort((a, b) => new Date(b.dateUploaded || 0) - new Date(a.dateUploaded || 0));
=======
  const photos = PhotoStore.getAll().slice().sort((a, b) => new Date(b.dateUploaded || 0) - new Date(a.dateUploaded || 0));
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a

  grid.innerHTML = photos.map(photo => galleryCardHTML(photo, variant)).join('');
}

function galleryCardHTML(photo, variant) {
  const safeName = escapeHTML(photo.name);

  if (variant === 'dashboard') {
    return `
      <div class="photo-card" data-photo-id="${photo.id}">
        <img src="${photo.url}" alt="${safeName}">
        <div class="photo-overlay"></div>
        <div class="photo-fav">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8Z"/></svg>
        </div>
        <div class="photo-meta">${safeName}</div>
      </div>`;
  }

  if (variant === 'storage') {
    return `
      <div class="photo-card" data-photo-id="${photo.id}">
        <img src="${photo.url}" alt="${safeName}">
        <div class="photo-overlay"></div>
        <div class="photo-meta">${safeName} · ${formatMB(photo.size)}</div>
      </div>`;
  }

  // 'upload' variant (default)
  return `
    <div class="photo-card" data-photo-id="${photo.id}">
      <img src="${photo.url}" alt="${safeName}">
      <div class="photo-overlay"></div>
      <div class="photo-meta">${safeName}</div>
    </div>`;
}

// =========================================================
// Upload list rendering (upload.html) — shows every stored photo
// as a "done" row.
// =========================================================
<<<<<<< HEAD
async function renderUploadList() {
=======
function renderUploadList() {
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
  if (typeof PhotoStore === 'undefined') return;
  const list = document.querySelector('[data-upload-list]');
  if (!list) return;

<<<<<<< HEAD
  const allPhotos = await PhotoStore.getAll();
  const photos = allPhotos.slice().sort((a, b) => new Date(b.dateUploaded || 0) - new Date(a.dateUploaded || 0));
  
=======
  const photos = PhotoStore.getAll().slice().sort((a, b) => new Date(b.dateUploaded || 0) - new Date(a.dateUploaded || 0));
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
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
// persisted into PhotoStore as the "fake database".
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
<<<<<<< HEAD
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
    alert("Error uploading file. Check console.");
  } finally {
    if (uploadBtn && originalText) uploadBtn.textContent = originalText;
  }

  await renderBoundStats();
  await renderGallery();
  await renderUploadList();
}

/**
 * Profile page: "Delete account" wipes PhotoStore 
=======
 * Persists newly picked files into PhotoStore (as the fake DB) and
 * re-renders whatever gallery/list/stat UI is on the current page.
 * Uses URL.createObjectURL for a local preview since there's no
 * real backend yet — swap this out once photos actually upload to S3.
 */
function handleFileSelection(fileList) {
  if (typeof PhotoStore === 'undefined') return;

  Array.from(fileList).forEach(file => {
    PhotoStore.add({
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(file)
    });
  });

  renderBoundStats();
  renderGallery();
  renderUploadList();
}

/**
 * Profile page: "Delete account" wipes PhotoStore (the fake DB)
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
 * so the whole app resets back to zero photos.
 */
function initDangerZone() {
  const deleteBtn = document.querySelector('.danger-row .btn-danger');
  if (!deleteBtn || typeof PhotoStore === 'undefined') return;

<<<<<<< HEAD
  deleteBtn.addEventListener('click', async () => {
=======
  deleteBtn.addEventListener('click', () => {
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
    const confirmed = confirm(
      'Delete your account? This clears every photo from local storage and cannot be undone.'
    );
    if (!confirmed) return;
<<<<<<< HEAD
    
    deleteBtn.textContent = 'Deleting...';
    await PhotoStore.clear();
    deleteBtn.textContent = 'Delete account';
    
    await renderBoundStats();
    await renderGallery();
    await renderUploadList();
=======
    PhotoStore.clear();
    renderBoundStats();
    renderGallery();
    renderUploadList();
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
  });
}

/**
 * Clicking the "x" on an upload row removes that photo from
<<<<<<< HEAD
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
=======
 * PhotoStore (the fake DB) and re-renders affected UI.
 */
function initFileCancelButtons() {
  document.querySelectorAll('.upload-row .file-cancel').forEach(btn => {
    btn.addEventListener('click', () => {
      const row = btn.closest('.upload-row');
      const id = row?.getAttribute('data-photo-id');
      if (id && typeof PhotoStore !== 'undefined') {
        PhotoStore.remove(id);
        renderBoundStats();
        renderGallery();
        renderUploadList();
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
      } else {
        row?.remove();
      }
    });
  });
}
