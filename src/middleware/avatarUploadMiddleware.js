const multer = require('multer');
const path = require('path');
const storageService = require('../services/storageService');

const storage = storageService.createMulterStorage({
  folder: 'default_avatars',
  filename: (req, file) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    return `avatar-${uniqueSuffix}${path.extname(file.originalname)}`;
  },
});

const uploadAvatar = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // Limit 2MB
  fileFilter: (req, file, cb) => {
    const filetypes = /jpeg|jpg|png|webp/;
    const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
    if (extname) return cb(null, true);
    cb(new Error('Hanya diperbolehkan mengunggah gambar (jpg, png, webp)'));
  },
});

module.exports = uploadAvatar;
