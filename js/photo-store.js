// =========================================================
// AWS Photos — PhotoStore
// A tiny localStorage-backed "database" of photo records.
// Stands in for a real backend (e.g. S3 + DynamoDB) until one exists.
//
// Record shape:
//   {
//     id:           string   — unique id, e.g. "photo_m3k2n1_a1b2c3"
//     name:         string   — original filename, e.g. "street_01.jpg"
//     size:         number   — file size in bytes
//     dateUploaded: string   — ISO 8601 timestamp
//     url:          string   — displayable image URL (remote URL or
//                              a local blob: URL created via
//                              URL.createObjectURL for files picked
//                              from disk in this session)
//   }
// =========================================================

const PhotoStore = (() => {
  const STORAGE_KEY = 'awsPhotos:photos';
  const STORAGE_LIMIT_BYTES = 100 * 1024 * 1024; // 100 MB free-plan cap

  let idCounter = 0;
  function generateId() {
    idCounter = (idCounter + 1) % 1000000;
    return 'photo_' + Date.now().toString(36) + '_' + idCounter.toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  // Seed data mirrors the two demo photos the static mockups shipped with,
  // so the UI looks identical on first load before any real uploads happen.
  function seedData() {
    return [
      {
        id: generateId(),
        name: 'street_01.jpg',
        size: 1352662, // ≈ 1.29 MB
        dateUploaded: '2026-07-18T10:22:00.000Z',
        url: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=400'
      },
      {
        id: generateId(),
        name: 'still_life.jpg',
        size: 3251024, // ≈ 3.10 MB
        dateUploaded: '2026-07-20T15:47:00.000Z',
        url: 'https://images.unsplash.com/photo-1533929736458-ca588d08c8be?w=400'
      }
    ];
  }

  function readRaw() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch (err) {
      console.error('PhotoStore: could not parse localStorage data, resetting.', err);
      return null;
    }
  }

  function writeRaw(photos) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(photos));
    } catch (err) {
      // Most likely a quota error (localStorage caps out around 5-10MB).
      console.error('PhotoStore: failed to write to localStorage.', err);
    }
    return photos;
  }

  // Ensures the store is initialized, seeding it on first run.
  function load() {
    const existing = readRaw();
    if (existing) return existing;
    return writeRaw(seedData());
  }

  /** Return every photo record. */
  function getAll() {
    return load();
  }

  /** Return a single photo record by id, or null. */
  function getById(id) {
    return load().find(p => p.id === id) || null;
  }

  /**
   * Add a new photo record.
   * @param {{name:string, size:number, url:string, dateUploaded?:string, id?:string}} photo
   * @returns {object} the stored record (with id/dateUploaded filled in)
   */
  function add(photo) {
    const photos = load();
    const record = {
      id: photo.id || generateId(),
      name: photo.name,
      size: photo.size,
      dateUploaded: photo.dateUploaded || new Date().toISOString(),
      url: photo.url
    };
    photos.push(record);
    writeRaw(photos);
    return record;
  }

  /** Remove a photo record by id. Returns the updated list. */
  function remove(id) {
    const photos = load().filter(p => p.id !== id);
    writeRaw(photos);
    return photos;
  }

  /** Wipe all photo records (keeps the key, empties the array). */
  function clear() {
    return writeRaw([]);
  }

  /** Reset back to the original demo seed data. */
  function reset() {
    return writeRaw(seedData());
  }

  /** Total bytes used across all stored photos. */
  function totalBytes() {
    return load().reduce((sum, p) => sum + (p.size || 0), 0);
  }

  /** Handy aggregate stats used across the dashboard/storage/profile pages. */
  function getStats() {
    const photos = load();
    const used = totalBytes();
    const remaining = Math.max(STORAGE_LIMIT_BYTES - used, 0);
    const largest = photos.reduce(
      (max, p) => (!max || p.size > max.size ? p : max),
      null
    );
    return {
      count: photos.length,
      usedBytes: used,
      remainingBytes: remaining,
      limitBytes: STORAGE_LIMIT_BYTES,
      usedPct: (used / STORAGE_LIMIT_BYTES) * 100,
      largest,
      averageBytes: photos.length ? used / photos.length : 0
    };
  }

  return {
    STORAGE_KEY,
    STORAGE_LIMIT_BYTES,
    getAll,
    getById,
    add,
    remove,
    clear,
    reset,
    totalBytes,
    getStats
  };
})();
