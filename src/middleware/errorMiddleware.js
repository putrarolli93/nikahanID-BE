const { errorResponse } = require('../utils/responseHelper');

module.exports = (err, req, res, next) => {
  console.error('Error:', err.message);
  console.error('Stack:', err.stack);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return errorResponse(res, 'Ukuran file terlalu besar melebihi batas maksimal.', 400);
  }

  if (err.name === 'MulterError') {
    return errorResponse(res, err.message || 'Gagal mengunggah file.', 400);
  }

  if (err.message && (err.message.includes('Hanya diperbolehkan mengunggah file musik') || err.message.includes('Hanya diperbolehkan mengunggah gambar'))) {
    return errorResponse(res, err.message, 400);
  }
  
  if (err.code === 'ER_DUP_ENTRY') {
    return errorResponse(res, 'Data sudah ada', 409);
  }
  
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return errorResponse(res, 'Referensi data tidak valid', 400);
  }
  
  errorResponse(res, err.message || 'Terjadi kesalahan pada server', 500);
};