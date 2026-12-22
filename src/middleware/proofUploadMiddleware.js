const multer = require('multer');
const path = require('path');
const storageService = require('../services/storageService');

const storage = storageService.createMulterStorage({
  folder: 'proofs',
  filename: (req, file) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    return `proof-${uniqueSuffix}${path.extname(file.originalname)}`;
  },
});

function checkFileType(file, cb) {
  const filetypes = /jpeg|jpg|png|gif|webp/;
  const extname = filetypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = filetypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  }
  cb(new Error('Hanya file gambar yang diizinkan!'));
}

const uploadProof = multer({
  storage,
  limits: { fileSize: 5000000 }, // 5MB
  fileFilter: (req, file, cb) => {
    checkFileType(file, cb);
  },
});

module.exports = uploadProof;
