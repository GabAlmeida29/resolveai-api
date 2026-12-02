import multer from 'multer';
import { env } from '../../config/env';
import { AppError } from '../errors/AppError';

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_IMAGE_SIZE_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      return callback(
        new AppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Formato de imagem não suportado (use JPEG, PNG ou WEBP)',
        ),
      );
    }
    callback(null, true);
  },
});
