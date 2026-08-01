// =========================================================
// AWS Photos — PhotoStore (S3 Backend)
// =========================================================

const PhotoStore = (() => {
  const S3_BUCKET = 'kaveen_photos';
  const STORAGE_LIMIT_BYTES = 100 * 1024 * 1024; // 100 MB free-plan cap

  function getS3() {
    if (typeof AWS === 'undefined' || !AWS.config.credentials) {
      throw new Error('AWS SDK not initialized or not logged in.');
    }
    return new AWS.S3({ params: { Bucket: S3_BUCKET } });
  }

  function getUserId() {
    const user = localStorage.getItem('aws_user');
    if (!user) throw new Error('No user logged in.');
    return user; 
  }
  
  function getPrefix() {
    return `users/${getUserId()}/photos/`;
  }

  async function getAll() {
    try {
      const s3 = getS3();
      const prefix = getPrefix();
      const data = await s3.listObjectsV2({ Prefix: prefix }).promise();
      
      const photos = data.Contents.map((obj) => {
        const url = s3.getSignedUrl('getObject', {
          Key: obj.Key,
          Expires: 3600
        });
        
        const name = obj.Key.replace(prefix, '').replace(/^\d+_/, ''); // Optional: strip timestamp if we prepended it
        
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
      console.error('PhotoStore.getAll error:', err);
      return [];
    }
  }

  async function getById(id) {
    const all = await getAll();
    return all.find(p => p.id === id) || null;
  }

  async function add(file) {
    try {
      const s3 = getS3();
      const key = `${getPrefix()}${Date.now()}_${file.name}`;
      
      await s3.putObject({
        Key: key,
        Body: file,
        ContentType: file.type || 'image/jpeg'
      }).promise();
      
      const url = s3.getSignedUrl('getObject', { Key: key, Expires: 3600 });
      
      return {
        id: key,
        name: file.name,
        size: file.size,
        dateUploaded: new Date().toISOString(),
        url: url
      };
    } catch (err) {
      console.error('PhotoStore.add error:', err);
      throw err;
    }
  }

  async function remove(id) {
    try {
      const s3 = getS3();
      await s3.deleteObject({ Key: id }).promise();
      return true;
    } catch (err) {
      console.error('PhotoStore.remove error:', err);
      return false;
    }
  }

  async function clear() {
    try {
      const s3 = getS3();
      const prefix = getPrefix();
      const data = await s3.listObjectsV2({ Prefix: prefix }).promise();
      
      if (data.Contents.length === 0) return true;
      
      const objectsToDelete = data.Contents.map(obj => ({ Key: obj.Key }));
      await s3.deleteObjects({
        Delete: {
          Objects: objectsToDelete,
          Quiet: true
        }
      }).promise();
      return true;
    } catch (err) {
      console.error('PhotoStore.clear error:', err);
      return false;
    }
  }

  async function reset() {
    return true; 
  }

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
