import type { Prisma } from '@prisma/client';

export interface UploadedImage {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface StoredImage {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  data: Buffer;
}

export interface StorageProvider {
  save(occurrenceId: string, file: UploadedImage, tx?: Prisma.TransactionClient): Promise<void>;
  get(occurrenceId: string): Promise<StoredImage | null>;
}
