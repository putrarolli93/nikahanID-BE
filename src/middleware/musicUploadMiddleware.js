const multer = require('multer');
const path = require('path');
const storageService = require('../services/storageService');

const mp3FileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype;
  if (ext === '.mp3' || mime === 'audio/mpeg' || mime === 'audio/mp3') {
    return cb(null, true);
  }
  cb(new Error('Hanya diperbolehkan mengunggah file musik format MP3 (.mp3)'));
};

const storage = storageService.createMulterStorage({
  folder: 'music',
  filename: (req, file) => {
    const { weddingId } = req.params;
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    return `music-${weddingId || 'inv'}-${uniqueSuffix}${path.extname(file.originalname)}`;
  },
});

const uploadMusic = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // Limit 15MB (admin default music)
  fileFilter: mp3FileFilter,
});

const customMusicStorage = storageService.createMulterStorage({
  folder: 'custom_music',
  filename: (req) => {
    const { weddingId } = req.params;
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    return `custom-music-${weddingId || 'inv'}-${uniqueSuffix}.mp3`;
  },
});

const strictMp3FileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === '.mp3') {
    return cb(null, true);
  }
  cb(new Error('Hanya diperbolehkan mengunggah file musik format MP3 (.mp3)'));
};

const uploadCustomMusic = multer({
  storage: customMusicStorage,
  limits: { fileSize: 4 * 1024 * 1024 }, // Limit 4MB for user custom MP3
  fileFilter: strictMp3FileFilter,
});

uploadMusic.custom = uploadCustomMusic;

module.exports = uploadMusic;
