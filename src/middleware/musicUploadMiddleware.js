const multer = require('multer');
const path = require('path');
const fs = require('fs');

const mp3FileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype;
  if (ext === '.mp3' || mime === 'audio/mpeg' || mime === 'audio/mp3') {
    return cb(null, true);
  }
  cb(new Error('Hanya diperbolehkan mengunggah file musik format MP3 (.mp3)'));
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/music';
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const { weddingId } = req.params;
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `music-${weddingId || 'inv'}-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

const uploadMusic = multer({
  storage: storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // Limit 15MB (admin default music)
  fileFilter: mp3FileFilter
});

const customMusicStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/custom_music';
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const { weddingId } = req.params;
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `custom-music-${weddingId || 'inv'}-${uniqueSuffix}.mp3`);
  }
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
  fileFilter: strictMp3FileFilter
});

uploadMusic.custom = uploadCustomMusic;

module.exports = uploadMusic;
