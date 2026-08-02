// =========================================================
<<<<<<< HEAD
// AWS Photos — PhotoStore (S3 Backend)
// Every S3 operation awaits initializeAWS() to guarantee
// valid Identity Pool credentials before touching S3.
// =========================================================

const PhotoStore = (() => {
  const S3_BUCKET = 'kaveen_photos';
  const STORAGE_LIMIT_BYTES = 100 * 1024 * 1024; // 100 MB free-plan cap

  /**
   * Ensures AWS credentials are ready, then returns an S3 client.
   * This is the SINGLE gate through which every S3 operation passes.
   */
  async function getS3() {
    // Wait for Identity Pool credentials to be fully refreshed
    console.log('[PhotoStore] getS3() — waiting for AWS credentials…');
    await window.initializeAWS();
    console.log('[PhotoStore] getS3() — credentials confirmed ✅');

    if (typeof AWS === 'undefined') {
      throw new Error('[PhotoStore] AWS SDK not loaded.');
    }
    if (!AWS.config.credentials) {
      throw new Error('[PhotoStore] AWS.config.credentials is null after initializeAWS().');
    }

    return new AWS.S3({ params: { Bucket: S3_BUCKET } });
  }

  function getUserId() {
    const user = localStorage.getItem('aws_user');
    if (!user) throw new Error('[PhotoStore] No user logged in.');
    return user; 
  }
  
  function getPrefix() {
    return `users/${getUserId()}/photos/`;
  }

  // -------------------------------------------------------
  // LIST all photos for the current user
  // -------------------------------------------------------
  async function getAll() {
    try {
      const s3 = await getS3();
      const prefix = getPrefix();

      console.log('[PhotoStore] listObjectsV2 — Bucket:', S3_BUCKET, ' Prefix:', prefix);
      const data = await s3.listObjectsV2({ Prefix: prefix }).promise();
      console.log('[PhotoStore] listObjectsV2 ✅ — returned', data.Contents.length, 'objects');

      const photos = data.Contents.map((obj) => {
        const url = s3.getSignedUrl('getObject', {
          Key: obj.Key,
          Expires: 3600
        });
        
        const name = obj.Key.replace(prefix, '').replace(/^\d+_/, '');
        
        return {
          id: obj.Key,
          name: name,
          size: obj.Size,
          dateUploaded: obj.LastModified.toISOString(),
          url: url
        };
      });
      
      return photos;
    } catch (err) {
      console.error('[PhotoStore] getAll ERROR:', err);
      return [];
    }
  }

  // -------------------------------------------------------
  // GET a single photo by its S3 key
  // -------------------------------------------------------
  async function getById(id) {
    const all = await getAll();
    return all.find(p => p.id === id) || null;
  }

  // -------------------------------------------------------
  // UPLOAD a file to S3
  // -------------------------------------------------------
  async function add(file) {
    try {
      const s3 = await getS3();
      const key = `${getPrefix()}${Date.now()}_${file.name}`;

      console.log('[PhotoStore] putObject (upload) — Key:', key, ' ContentType:', file.type || 'image/jpeg', ' Size:', file.size, 'bytes');

      await s3.putObject({
        Key: key,
        Body: file,
        ContentType: file.type || 'image/jpeg'
      }).promise();

      console.log('[PhotoStore] putObject ✅ — upload complete for:', key);

      const url = s3.getSignedUrl('getObject', { Key: key, Expires: 3600 });
      
      return {
        id: key,
        name: file.name,
        size: file.size,
        dateUploaded: new Date().toISOString(),
        url: url
      };
    } catch (err) {
      console.error('[PhotoStore] add (upload) ERROR:', err);
      throw err;
    }
  }

  // -------------------------------------------------------
  // DELETE a single photo by its S3 key
  // -------------------------------------------------------
  async function remove(id) {
    try {
      const s3 = await getS3();

      console.log('[PhotoStore] deleteObject — Key:', id);
      await s3.deleteObject({ Key: id }).promise();
      console.log('[PhotoStore] deleteObject ✅ — deleted:', id);

      return true;
    } catch (err) {
      console.error('[PhotoStore] remove ERROR:', err);
      return false;
    }
  }

  // -------------------------------------------------------
  // CLEAR all photos for the current user
  // -------------------------------------------------------
  async function clear() {
    try {
      const s3 = await getS3();
      const prefix = getPrefix();

      console.log('[PhotoStore] clear — listing objects for deletion, Prefix:', prefix);
      const data = await s3.listObjectsV2({ Prefix: prefix }).promise();
      
      if (data.Contents.length === 0) {
        console.log('[PhotoStore] clear — nothing to delete');
        return true;
      }
      
      const objectsToDelete = data.Contents.map(obj => ({ Key: obj.Key }));
      console.log('[PhotoStore] deleteObjects — deleting', objectsToDelete.length, 'objects');

      await s3.deleteObjects({
        Delete: {
          Objects: objectsToDelete,
          Quiet: true
        }
      }).promise();

      console.log('[PhotoStore] deleteObjects ✅ — all objects deleted');
      return true;
    } catch (err) {
      console.error('[PhotoStore] clear ERROR:', err);
      return false;
    }
  }

  async function reset() {
    return true; 
  }

  // -------------------------------------------------------
  // STATS helpers
  // -------------------------------------------------------
  async function totalBytes() {
    const photos = await getAll();
    return photos.reduce((sum, p) => sum + (p.size || 0), 0);
  }

  async function getStats() {
    const photos = await getAll();
    const used = photos.reduce((sum, p) => sum + (p.size || 0), 0);
=======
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
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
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
<<<<<<< HEAD
=======
    STORAGE_KEY,
>>>>>>> f9728aa1ef1ed0d0b9afad77475388b94fcbfc8a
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
