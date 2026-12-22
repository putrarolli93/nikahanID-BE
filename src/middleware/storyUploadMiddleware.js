const multer = require('multer');
const path = require('path');
const storageService = require('../services/storageService');

const storage = storageService.createMulterStorage({
  folder: 'stories',
  filename: (req, file) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    return `story-${uniqueSuffix}${path.extname(file.originalname)}`;
  },
});

const uploadStory = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 }, // 3MB limit
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|webp/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    if (extname) return cb(null, true);
    cb(new Error('Hanya diperbolehkan mengunggah gambar (jpg, png, webp)'));
  },
});

module.exports = uploadStory;
