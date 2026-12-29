import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const uploadsDirectory = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDirectory, { recursive: true });

const storage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadsDirectory);
  },
  filename(req, file, cb) {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${safeName}`);
  }
});

const allowedMimeTypes = new Set(['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']);

const uploader = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    if (!allowedMimeTypes.has(file.mimetype)) {
      cb(new ApiError(400, 'Only PDF, JPEG, and PNG files are allowed', 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  }
});

export const uploadSingleReport = uploader.single('report');

export function ensureUploadedReport(req, res, next) {
  if (!req.file) {
    next(new ApiError(400, 'report file is required', 'MISSING_FILE'));
    return;
  }
  next();
}
