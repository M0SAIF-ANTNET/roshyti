import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrescriptionFileKind } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { constants as fsConstants, createReadStream, promises as fs } from 'node:fs';
import { join, resolve } from 'node:path';
import { appConfig } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';

const ALLOWED: Record<string, PrescriptionFileKind> = {
  'image/jpeg': PrescriptionFileKind.IMAGE,
  'image/png': PrescriptionFileKind.IMAGE,
  'application/pdf': PrescriptionFileKind.PDF,
};

const EXTENSIONS: Record<string, string> = { 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf' };

/**
 * Prescription files are stored outside any static/public directory, under a
 * random name, and are only ever streamed back through an authenticated route
 * that checks ownership. The stored name never derives from user input.
 */
@Injectable()
export class PrescriptionFilesService implements OnModuleInit {
  private readonly logger = new Logger(PrescriptionFilesService.name);

  constructor(private readonly prisma: PrismaService) {}

  get rootDir(): string {
    return resolve(appConfig.uploadDir);
  }

  /**
   * Report a storage directory the process cannot write to at boot, instead of
   * letting the first upload fail with a bare 500. On a host with a read-only
   * root filesystem (a Vercel container) UPLOAD_DIR must point into the writable
   * temp space, e.g. /tmp/roshyti/uploads.
   */
  onModuleInit(): void {
    void this.ensureRoot().catch((error: unknown) => {
      this.logger.error(
        `Prescription upload directory ${this.rootDir} is not writable: ` +
          `${error instanceof Error ? error.message : String(error)}. Uploads will fail until UPLOAD_DIR points at a writable path.`,
      );
    });
  }

  /** Create the upload root if needed and prove it accepts writes. */
  private async ensureRoot(): Promise<string> {
    const dir = this.rootDir;
    await fs.mkdir(dir, { recursive: true });
    await fs.access(dir, fsConstants.W_OK);
    return dir;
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
    try {
      const rootDir = await this.ensureRoot().catch((error: unknown) => {
        this.logger.error(
          `Cannot write prescription files to ${this.rootDir}: ${error instanceof Error ? error.message : String(error)}`,
        );
        throw new ServiceUnavailableException(
          'Prescription storage is not writable on this server. Nothing was saved; the file was discarded rather than recorded as uploaded.',
        );
      });
      await this.assertRealType(file.path, file.mimetype);

      const bytes = await fs.readFile(file.path);
      const checksum = createHash('sha256').update(bytes).digest('hex');
      const storedName = `${randomUUID()}${EXTENSIONS[file.mimetype] ?? ''}`;
      const targetDir = join(rootDir, prescriptionId);
      await fs.mkdir(targetDir, { recursive: true });
      const targetPath = join(targetDir, storedName);
      try {
        await fs.rename(file.path, targetPath);
      } catch (error) {
        // The temporary upload can sit on a different filesystem (TMPDIR versus
        // the upload volume), where rename is not permitted; copy instead.
        if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
        await fs.copyFile(file.path, targetPath);
        await fs.rm(file.path, { force: true });
      }

      return await this.prisma.prescriptionFile.create({
        data: {
          prescriptionId,
          uploadedById: userId,
          originalName: file.originalname.slice(0, 200),
          storedName: `${prescriptionId}/${storedName}`,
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
    const absolute = join(this.rootDir, record.storedName);
    try {
      await fs.access(absolute);
    } catch {
      this.logger.error(`Stored prescription file is missing on disk: ${record.storedName}`);
      // Honest about why: a host without persistent storage keeps uploads only
      // for the life of the instance that received them.
      throw new NotFoundException(
        'This file is no longer available on this server. Uploads are kept on local disk, so they do not survive a restart or a new deployment; ask the patient to upload the file again.',
      );
    }
    return { record, stream: createReadStream(absolute) };
  }

  async remove(prescriptionId: string, fileId: string) {
    const record = await this.prisma.prescriptionFile.findFirst({ where: { id: fileId, prescriptionId } });
    if (!record) throw new NotFoundException('File not found');
    await this.prisma.prescriptionFile.delete({ where: { id: record.id } });
    await fs.rm(join(this.rootDir, record.storedName), { force: true }).catch(() => undefined);
    return { success: true };
  }
}
