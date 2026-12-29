import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

export function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: { message: 'File exceeds the 5MB limit', code: 'FILE_TOO_LARGE' }
      });
    }
    return res.status(400).json({
      error: { message: err.message, code: err.code }
    });
  }

  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: { message: err.message, code: err.code }
    });
  }

  console.error(err);
  return res.status(500).json({
    error: { message: 'Internal server error', code: 'INTERNAL_SERVER_ERROR' }
  });
}
