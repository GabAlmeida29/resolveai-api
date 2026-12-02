import { prisma } from '../prisma';
import type { StorageProvider } from './storage.provider';

export const databaseStorage: StorageProvider = {
  async save(occurrenceId, file, tx = prisma) {
    await tx.attachment.create({
      data: {
        occurrenceId,
        fileName: file.originalname.slice(0, 255),
        mimeType: file.mimetype,
        sizeBytes: file.size,
        data: file.buffer,
      },
    });
  },

  async get(occurrenceId) {
    const attachment = await prisma.attachment.findUnique({ where: { occurrenceId } });
    if (!attachment) return null;
    return {
      fileName: attachment.fileName,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      data: Buffer.from(attachment.data),
    };
  },
};

export const storage: StorageProvider = databaseStorage;
