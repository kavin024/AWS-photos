// =========================================================
// AWS Photos — PhotoStore (S3 Backend)
// Every S3 operation awaits initializeAWS() to guarantee
// valid Identity Pool credentials before touching S3.
// =========================================================

const PhotoStore = (() => {
  const S3_BUCKET = 'kavin-photos';
  const STORAGE_LIMIT_BYTES = 100 * 1024 * 1024; // 100 MB free-plan cap

  // Last S3/AWS error (if any). Cleared after every successful operation.
  // app.js renders a visible banner from this.
  let lastError = null;
  function setLastError(err) {
    lastError = err || null;
  }

  /**
   * Ensures AWS credentials are ready, then returns an S3 client.
   * This is the SINGLE gate through which every S3 operation passes.
   */
  async function getS3() {
<<<<<<< HEAD
    // Wait for Identity Pool credentials to be fully refreshed.
    // Prefer the self-healing ensureCredentials() when available,
    // falling back to initializeAWS() for older call sites.
    console.log('[PhotoStore] getS3() — waiting for AWS credentials…');
    if (typeof window.ensureCredentials === 'function') {
      await window.ensureCredentials();
    } else {
      await window.initializeAWS();
    }
=======
    if (typeof AWS === 'undefined') {
      throw new Error('[PhotoStore] AWS SDK not loaded on this page.');
    }

    // Wait for Identity Pool credentials to be fully refreshed.
    // Guard with a timeout so a dead credential Promise can never hang the UI.
    console.log('[PhotoStore] getS3() — waiting for AWS credentials…');
    await Promise.race([
      window.initializeAWS(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(
          'Timed out waiting for AWS credentials. ' +
          'Open the browser console and run getAWSStatus() for diagnostics.'
        )), 15000)
      )
    ]);
>>>>>>> 69abb58 (Update authentication, style, and photo storage features)
    console.log('[PhotoStore] getS3() — credentials confirmed ✅');

    const creds = AWS.config.credentials;
    if (!creds) {
      throw new Error('[PhotoStore] AWS.config.credentials is null after initializeAWS(). Run getAWSStatus() in the console.');
    }
<<<<<<< HEAD
    if (!AWS.config || !AWS.config.credentials) {
      throw new Error('[PhotoStore] AWS.config.credentials is null after ensureCredentials().');
=======
    if (!creds.accessKeyId || !creds.identityId) {
      throw new Error('[PhotoStore] AWS credentials exist but are missing accessKeyId/identityId. Run getAWSStatus() in the console.');
>>>>>>> 69abb58 (Update authentication, style, and photo storage features)
    }

    setLastError(null);
    return new AWS.S3({
      apiVersion: '2006-03-01',
      region: 'eu-north-1',
      signatureVersion: 'v4',
      params: { Bucket: S3_BUCKET }
    });
  }

  /**
   * Stable per-user folder key.
   * Prefers the Cognito Identity Pool identityId (guaranteed unique per user)
   * and falls back to a sanitised email address.
   */
  function getUserId() {
    if (typeof AWS !== 'undefined' && AWS.config && AWS.config.credentials && AWS.config.credentials.identityId) {
      return AWS.config.credentials.identityId;
    }
    const user = localStorage.getItem('aws_user');
    if (!user) throw new Error('[PhotoStore] No user logged in.');
    return user;
  }

  function sanitizeKeyPart(value) {
    return String(value)
      .replace(/[^a-zA-Z0-9._@-]/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 200);
  }
  
  function getPrefix() {
    return `users/${sanitizeKeyPart(getUserId())}/photos/`;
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
      const contents = data.Contents || [];
      console.log('[PhotoStore] listObjectsV2 ✅ — returned', contents.length, 'objects');

      const photos = contents.map((obj) => {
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
      setLastError(err);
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
      setLastError(err);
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
      setLastError(err);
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
      const contents = data.Contents || [];
      
      if (contents.length === 0) {
        console.log('[PhotoStore] clear — nothing to delete');
        return true;
      }
      
      const objectsToDelete = contents.map(obj => ({ Key: obj.Key }));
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
      setLastError(err);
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
>>>>>>> 69abb58 (Update authentication, style, and photo storage features)
    S3_BUCKET,
    STORAGE_LIMIT_BYTES,
    getLastError: () => lastError,
    getAll,
    getById,
    add,
    remove,
    clear,
    reset,
    totalBytes,
    getStats,
    /**
     * Direct diagnostic: confirms S3 + Identity Pool are reachable.
     *   await PhotoStore.diagnose()
     */
    diagnose: async function () {
      const result = { bucket: S3_BUCKET, user: null, listOk: false };
      try {
        const s3 = await getS3();
        result.user = getUserId();
        await s3.listObjectsV2({ Prefix: getPrefix(), MaxKeys: 1 }).promise();
        result.listObjects = true;
      } catch (e) {
        result.error = e.code || e.message;
        console.error('[PhotoStore] diagnose() failed:', e);
      }
      return result;
    }
  };
})();
