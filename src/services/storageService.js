const fs = require('fs');
const path = require('path');
const express = require('express');
const {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} = require('@aws-sdk/client-s3');

const UPLOADS_ROOT = path.resolve(__dirname, '../../uploads');

let cachedS3Client = null;
let cachedS3Signature = '';

function getDriver() {
  const raw = (process.env.STORAGE_DRIVER || 'local').trim().toLowerCase();
  return raw === 's3' || raw === 'r2' ? 's3' : 'local';
}

function isS3Driver() {
  return getDriver() === 's3';
}

function getBucket() {
  return (process.env.S3_BUCKET || '').trim();
}

function getKeyPrefix() {
  const raw = (process.env.S3_KEY_PREFIX || '').trim().replace(/^\/+|\/+$/g, '');
  return raw ? `${raw}/` : '';
}

function getPublicBaseUrl() {
  return (process.env.STORAGE_PUBLIC_URL || '').trim().replace(/\/+$/, '');
}

function getS3Client() {
  const endpoint = (process.env.S3_ENDPOINT || '').trim();
  const region = (process.env.S3_REGION || 'auto').trim();
  const accessKeyId = (process.env.S3_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || '').trim();
  const forcePathStyle = (process.env.S3_FORCE_PATH_STYLE || 'false').trim().toLowerCase() === 'true';

  if (!endpoint || !getBucket() || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'Konfigurasi S3/R2 belum lengkap. Pastikan S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, dan S3_SECRET_ACCESS_KEY sudah diisi di .env'
    );
  }

  const signature = `${endpoint}|${region}|${accessKeyId}|${forcePathStyle}`;
  if (!cachedS3Client || cachedS3Signature !== signature) {
    cachedS3Client = new S3Client({
      region,
      endpoint,
      forcePathStyle,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
    cachedS3Signature = signature;
  }

  return cachedS3Client;
}

/**
 * Normalize a DB URL or key into a safe relative path under "uploads/..."
 * e.g. "https://cdn.site/uploads/moments/a.jpg" -> "uploads/moments/a.jpg"
 *      "/uploads/moments/a.jpg"                 -> "uploads/moments/a.jpg"
 *      "uploads/moments/a.jpg"                  -> "uploads/moments/a.jpg"
 */
function normalizeRelativeUploadPath(rawUrlOrKey) {
  if (!rawUrlOrKey || typeof rawUrlOrKey !== 'string') return null;

  let clean = rawUrlOrKey.trim().replace(/^https?:\/\/[^/]+/i, '');
  clean = clean.split('?')[0].split('#')[0];
  clean = clean.replace(/^\/+/, '');

  const prefix = getKeyPrefix();
  if (prefix && clean.startsWith(prefix)) {
    clean = clean.slice(prefix.length);
  }

  if (!clean.startsWith('uploads/')) return null;

  const normalized = path.posix.normalize(clean);
  if (!normalized.startsWith('uploads/') || normalized.includes('..')) {
    return null;
  }

  return normalized;
}

function toObjectKey(rawUrlOrKey) {
  const rel = normalizeRelativeUploadPath(rawUrlOrKey);
  if (!rel) return null;
  return `${getKeyPrefix()}${rel}`;
}

function toPublicPath(folder, filename) {
  const cleanFolder = String(folder || '').replace(/^\/+|\/+$/g, '');
  return `/uploads/${cleanFolder}/${filename}`;
}

function guessContentType(filePath) {
  const ext = path.extname(filePath || '').toLowerCase();
  const map = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
  };
  return map[ext] || 'application/octet-stream';
}

async function uploadBuffer({ buffer, folder, filename, contentType }) {
  const cleanFolder = String(folder || '').replace(/^\/+|\/+$/g, '');
  const publicPath = toPublicPath(cleanFolder, filename);
  const key = toObjectKey(publicPath);
  const resolvedContentType = contentType || guessContentType(filename);

  if (isS3Driver()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: getBucket(),
        Key: key,
        Body: buffer,
        ContentType: resolvedContentType,
        CacheControl: 'public, max-age=31536000, immutable',
      })
    );

    return {
      filename,
      key,
      publicPath,
      path: key,
      size: buffer.length,
      storageDriver: 's3',
    };
  }

  const targetDir = path.join(UPLOADS_ROOT, cleanFolder);
  await fs.promises.mkdir(targetDir, { recursive: true });
  const localPath = path.join(targetDir, filename);
  await fs.promises.writeFile(localPath, buffer);

  return {
    filename,
    key,
    publicPath,
    path: localPath,
    size: buffer.length,
    storageDriver: 'local',
  };
}

async function deleteFile(rawUrlOrKey) {
  const rel = normalizeRelativeUploadPath(rawUrlOrKey);
  if (!rel) return false;

  let deleted = false;

  if (isS3Driver()) {
    try {
      const client = getS3Client();
      const key = `${getKeyPrefix()}${rel}`;
      await client.send(
        new DeleteObjectCommand({
          Bucket: getBucket(),
          Key: key,
        })
      );
      deleted = true;
    } catch (err) {
      console.error(`Failed to delete object from S3/R2 (${rel}):`, err.message);
    }
  }

  // Also remove local file if it exists (handles local driver or leftover local files)
  try {
    const relativeToUploads = rel.replace(/^uploads\//, '');
    const resolvedPath = path.resolve(UPLOADS_ROOT, relativeToUploads);
    if (resolvedPath.startsWith(UPLOADS_ROOT + path.sep) && fs.existsSync(resolvedPath)) {
      await fs.promises.unlink(resolvedPath);
      deleted = true;
    }
  } catch (err) {
    console.error(`Failed to delete local upload (${rel}):`, err.message);
  }

  return deleted;
}

async function cleanupMulterFile(file) {
  if (!file) return;
  const target = file.publicPath || file.key || (file.path && file.path.includes('uploads') ? file.path : null);
  if (target) {
    await deleteFile(target);
  }
}

async function cleanupMulterFiles(files) {
  if (!Array.isArray(files)) return;
  await Promise.all(files.map((f) => cleanupMulterFile(f)));
}

/**
 * Drop-in Multer StorageEngine that uploads to S3/R2 when STORAGE_DRIVER=s3
 * or saves to local disk when STORAGE_DRIVER=local.
 */
function createMulterStorage({ folder, filename }) {
  return {
    _handleFile(req, file, cb) {
      const chunks = [];
      let truncated = false;
      let done = false;

      const finish = (err, info) => {
        if (done) return;
        done = true;
        cb(err, info);
      };

      file.stream.on('data', (chunk) => {
        chunks.push(chunk);
      });

      file.stream.on('limit', () => {
        truncated = true;
      });

      file.stream.on('error', (err) => {
        finish(err);
      });

      file.stream.on('end', async () => {
        if (truncated) {
          // Multer will emit LIMIT_FILE_SIZE error automatically; do not upload truncated data
          return finish(null, { size: 0 });
        }

        try {
          const buffer = Buffer.concat(chunks);
          const resolvedFolder = typeof folder === 'function' ? folder(req, file) : folder;
          const resolvedFilename =
            typeof filename === 'function'
              ? filename(req, file)
              : `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname)}`;

          const result = await uploadBuffer({
            buffer,
            folder: resolvedFolder,
            filename: resolvedFilename,
            contentType: file.mimetype || guessContentType(resolvedFilename),
          });

          finish(null, result);
        } catch (err) {
          finish(err);
        }
      });
    },

    _removeFile(req, file, cb) {
      cleanupMulterFile(file)
        .then(() => cb(null))
        .catch((err) => cb(err));
    },
  };
}

/**
 * Express middleware mounted at /uploads:
 * - STORAGE_DRIVER=local: serves directly from local disk.
 * - STORAGE_DRIVER=s3 + STORAGE_PUBLIC_URL set: redirects 302 to CDN/public bucket URL
 *   (with optional local fallback if asset only exists locally, e.g. unmigrated defaults).
 * - STORAGE_DRIVER=s3 + no STORAGE_PUBLIC_URL: streams directly from R2/S3 with Range support
 *   and falls back to local disk for unmigrated default assets.
 */
function createUploadsMiddleware() {
  const router = express.Router();
  const staticHandler = express.static(UPLOADS_ROOT);

  router.get('*', async (req, res, next) => {
    if (!isS3Driver()) {
      return staticHandler(req, res, next);
    }

    let decodedPath;
    try {
      decodedPath = decodeURIComponent(req.path || '');
    } catch {
      return res.status(400).json({ success: false, message: 'Invalid file path' });
    }

    const rel = normalizeRelativeUploadPath(`/uploads${decodedPath}`);
    if (!rel) {
      return res.status(400).json({ success: false, message: 'Invalid upload path' });
    }

    const publicBaseUrl = getPublicBaseUrl();
    if (publicBaseUrl) {
      // If a default static asset only lives on local disk before full bucket sync, serve locally;
      // otherwise redirect straight to public CDN/R2 URL.
      const relativeToUploads = rel.replace(/^uploads\//, '');
      const localCandidate = path.resolve(UPLOADS_ROOT, relativeToUploads);
      const isStaticDefaultDir =
        relativeToUploads.startsWith('default_avatars/') ||
        relativeToUploads.startsWith('default_banks/') ||
        relativeToUploads.startsWith('music/') ||
        relativeToUploads.startsWith('templates/');

      if (
        isStaticDefaultDir &&
        localCandidate.startsWith(UPLOADS_ROOT + path.sep) &&
        fs.existsSync(localCandidate)
      ) {
        return staticHandler(req, res, next);
      }

      return res.redirect(302, `${publicBaseUrl}/${getKeyPrefix()}${rel}`);
    }

    try {
      const client = getS3Client();
      const key = `${getKeyPrefix()}${rel}`;
      const commandInput = {
        Bucket: getBucket(),
        Key: key,
      };

      if (req.headers.range) {
        commandInput.Range = req.headers.range;
      }
      if (req.headers['if-none-match']) {
        commandInput.IfNoneMatch = req.headers['if-none-match'];
      }

      const s3Res = await client.send(new GetObjectCommand(commandInput));

      res.setHeader('Content-Type', s3Res.ContentType || guessContentType(rel));
      res.setHeader('Cache-Control', s3Res.CacheControl || 'public, max-age=31536000, immutable');
      res.setHeader('Accept-Ranges', 'bytes');

      if (s3Res.ETag) {
        res.setHeader('ETag', s3Res.ETag);
      }
      if (s3Res.ContentLength !== undefined) {
        res.setHeader('Content-Length', s3Res.ContentLength);
      }
      if (s3Res.ContentRange) {
        res.setHeader('Content-Range', s3Res.ContentRange);
        res.status(206);
      } else {
        res.status(200);
      }

      s3Res.Body.on('error', (streamErr) => {
        console.error('Error streaming object from S3/R2:', streamErr.message);
        if (!res.headersSent) {
          res.status(500).end();
        } else {
          res.end();
        }
      });

      return s3Res.Body.pipe(res);
    } catch (err) {
      const statusCode = err?.$metadata?.httpStatusCode;
      if (statusCode === 304) {
        return res.status(304).end();
      }
      if (err?.name === 'NoSuchKey' || statusCode === 404) {
        // Graceful fallback to local disk (e.g., default avatars/music/templates or pre-migration files)
        return staticHandler(req, res, next);
      }
      console.error(`Error fetching object from S3/R2 (${rel}):`, err.message);
      return staticHandler(req, res, next);
    }
  });

  return router;
}

module.exports = {
  UPLOADS_ROOT,
  getDriver,
  isS3Driver,
  getBucket,
  getPublicBaseUrl,
  normalizeRelativeUploadPath,
  toObjectKey,
  toPublicPath,
  uploadBuffer,
  deleteFile,
  cleanupMulterFile,
  cleanupMulterFiles,
  createMulterStorage,
  createUploadsMiddleware,
};
