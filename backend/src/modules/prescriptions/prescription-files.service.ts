import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrescriptionFileKind } from '@prisma/client';
import { del, get, put } from '@vercel/blob';
import { createHash, randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { Readable } from 'node:stream';
import { appConfig } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';

const ALLOWED: Record<string, PrescriptionFileKind> = {
  'image/jpeg': PrescriptionFileKind.IMAGE,
  'image/png': PrescriptionFileKind.IMAGE,
  'application/pdf': PrescriptionFileKind.PDF,
};

const EXTENSIONS: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf' };

/**
 * Prescription files live in a private object store, under a random key, and are
 * only ever streamed back through an authenticated route that checks ownership.
 * The stored key never derives from user input.
 *
 * They are deliberately not kept on the container's disk: a container is
 * replaced on every deployment and scaled to zero when idle, so a file written
 * locally is gone the next time a pharmacist opens it. The store's read-write
 * token is injected as BLOB_READ_WRITE_TOKEN and read by the client.
 */
@Injectable()
export class PrescriptionFilesService {
  private readonly logger = new Logger(PrescriptionFilesService.name);

  constructor(private readonly prisma: PrismaService) {}

  private assertStoreConfigured(): void {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      this.logger.error('BLOB_READ_WRITE_TOKEN is not set: prescription files cannot be stored');
      throw new ServiceUnavailableException(
        'Prescription storage is not configured on this server. Nothing was saved; the file was discarded rather than recorded as uploaded.',
      );
    }
  }

  validateUpload(file: { mimetype: string; size: number; originalname: string }): PrescriptionFileKind {
    const kind = ALLOWED[file.mimetype];
    if (!kind) throw new BadRequestException('Only JPG, PNG and PDF prescription files are accepted');
    const maxBytes = appConfig.maxPrescriptionFileMb * 1024 * 1024;
    if (file.size > maxBytes) {
      throw new BadRequestException(`File is larger than the ${appConfig.maxPrescriptionFileMb} MB limit`);
    }
    if (file.size === 0) throw new BadRequestException('The uploaded file is empty');
    return kind;
  }

  /** Magic-byte check: the declared MIME type is not trusted on its own. */
  async assertRealType(filePath: string, mimetype: string): Promise<void> {
    const handle = await fs.open(filePath, 'r');
    try {
      const buffer = Buffer.alloc(8);
      await handle.read(buffer, 0, 8, 0);
      const isPdf = buffer.subarray(0, 5).toString('latin1') === '%PDF-';
      const isPng = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      const ok =
        (mimetype === 'application/pdf' && isPdf) ||
        (mimetype === 'image/png' && isPng) ||
        (mimetype === 'image/jpeg' && isJpeg);
      if (!ok) throw new BadRequestException('The file content does not match the declared type');
    } finally {
      await handle.close();
    }
  }

  async store(
    prescriptionId: string,
    userId: string,
    file: { path: string; mimetype: string; size: number; originalname: string },
  ): Promise<unknown> {
    const kind = this.validateUpload(file);
    this.assertStoreConfigured();
    try {
      await this.assertRealType(file.path, file.mimetype);

      const bytes = await fs.readFile(file.path);
      const checksum = createHash('sha256').update(bytes).digest('hex');
      const storedName = `${prescriptionId}/${randomUUID()}${EXTENSIONS[file.mimetype] ?? ''}`;
      try {
        await put(storedName, bytes, {
          access: 'private',
          contentType: file.mimetype,
          addRandomSuffix: false,
          allowOverwrite: false,
        });
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        this.logger.error(`Cannot store prescription file ${storedName}: ${reason}`);
        // The reason is the object store's own words (a missing store, a
        // rejected access mode). It never contains the token, and without it a
        // refused upload is impossible to diagnose from the client side.
        throw new ServiceUnavailableException(
          `Prescription storage refused the file: ${reason.slice(0, 200)}. Nothing was saved; the file was discarded rather than recorded as uploaded.`,
        );
      }

      return await this.prisma.prescriptionFile.create({
        data: {
          prescriptionId,
          uploadedById: userId,
          originalName: file.originalname.slice(0, 200),
          storedName,
          mimeType: file.mimetype,
          sizeBytes: file.size,
          kind,
          checksum,
        },
      });
    } catch (error) {
      await fs.rm(file.path, { force: true }).catch(() => undefined);
      throw error;
    }
  }

  async open(prescriptionId: string, fileId: string) {
    const record = await this.prisma.prescriptionFile.findFirst({ where: { id: fileId, prescriptionId } });
    if (!record) throw new NotFoundException('File not found');
    this.assertStoreConfigured();
    const blob = await get(record.storedName, { access: 'private' });
    if (!blob || blob.statusCode !== 200 || !blob.stream) {
      this.logger.error(`Stored prescription file is missing from the object store: ${record.storedName}`);
      throw new NotFoundException(
        'This file is not in storage any more. Ask the patient to upload the file again.',
      );
    }
    return { record, stream: Readable.fromWeb(blob.stream as Parameters<typeof Readable.fromWeb>[0]) };
  }

  async remove(prescriptionId: string, fileId: string) {
    const record = await this.prisma.prescriptionFile.findFirst({ where: { id: fileId, prescriptionId } });
    if (!record) throw new NotFoundException('File not found');
    await this.prisma.prescriptionFile.delete({ where: { id: record.id } });
    await del(record.storedName).catch((error: unknown) => {
      this.logger.warn(
        `Deleted prescription file row but not its object ${record.storedName}: ${error instanceof Error ? error.message : String(error)}`,
      );
    });
    return { success: true };
  }
}
