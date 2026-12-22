import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import type { Response } from 'express';
import { diskStorage } from 'multer';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/types';
import { appConfig } from '../../config/env';
import { ClaimPrescriptionDto } from '../doctors/dto/doctor.dto';
import { PrescriptionFilesService } from './prescription-files.service';
import { PrescriptionOcrService } from './prescription-ocr.service';
import { PrescriptionsService } from './prescriptions.service';
import {
  CreatePrescriptionDto,
  PrescriptionItemInputDto,
  PrescriptionListQueryDto,
  UpdatePrescriptionDto,
  UpdatePrescriptionItemDto,
} from './dto/prescription.dto';

@ApiTags('prescriptions')
@ApiBearerAuth()
@Roles(RoleName.PATIENT)
@Controller('prescriptions')
export class PrescriptionsController {
  constructor(
    private readonly prescriptions: PrescriptionsService,
    private readonly files: PrescriptionFilesService,
    private readonly ocr: PrescriptionOcrService,
  ) {}

  @Post('claim')
  @ApiOperation({
    summary: 'Redeem a claim code a doctor issued, so the electronic prescription becomes yours',
  })
  claim(@CurrentUser() user: AuthenticatedUser, @Body() dto: ClaimPrescriptionDto) {
    return this.prescriptions.claim(user, dto);
  }

  @Post()
  @ApiOperation({ summary: 'Create a prescription by entering its medicines manually' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePrescriptionDto) {
    return this.prescriptions.create(user, dto);
  }

  @Get()
  @ApiOperation({ summary: 'List my prescriptions' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: PrescriptionListQueryDto) {
    return this.prescriptions.list(user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One prescription with items, files, optimization requests and orders' })
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.prescriptions.findOne(user, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit prescription header fields while it is still a draft' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdatePrescriptionDto,
  ) {
    return this.prescriptions.update(user, id, dto);
  }

  @Post(':id/items')
  @ApiOperation({ summary: 'Add one medicine to a draft prescription' })
  addItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: PrescriptionItemInputDto,
  ) {
    return this.prescriptions.addItem(user, id, dto);
  }

  @Patch(':id/items/:itemId')
  @ApiOperation({ summary: 'Edit one prescription item' })
  updateItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
    @Body() dto: UpdatePrescriptionItemDto,
  ) {
    return this.prescriptions.updateItem(user, id, itemId, dto);
  }

  @Delete(':id/items/:itemId')
  @ApiOperation({ summary: 'Remove one prescription item' })
  removeItem(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
  ) {
    return this.prescriptions.removeItem(user, id, itemId);
  }

  @Post(':id/confirm')
  @ApiOperation({ summary: 'Confirm the prescription so it can be optimized' })
  confirm(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.prescriptions.confirm(user, id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel a prescription that has no open order' })
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.prescriptions.cancel(user, id);
  }

  @Post(':id/files')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, callback) => callback(null, tmpdir()),
        filename: (_req, _file, callback) => callback(null, `roshyti-upload-${randomUUID()}`),
      }),
      limits: { fileSize: appConfig.maxPrescriptionFileMb * 1024 * 1024, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Attach a JPG, PNG or PDF prescription file (stored privately, not web-served)' })
  async upload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('No file was uploaded');
    await this.prescriptions.requireOwnedForUpload(user, id);
    return this.files.store(id, user.id, file);
  }


  @Post(':id/ocr')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: (_req, _file, callback) => callback(null, tmpdir()),
        filename: (_req, _file, callback) => callback(null, `roshyti-ocr-${randomUUID()}`),
      }),
      limits: { fileSize: appConfig.maxPrescriptionFileMb * 1024 * 1024, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({
    summary: 'Read a prescription photo or PDF and return catalogue suggestions',
    description:
      'Calls the optimization service POST /ocr with the medicine catalogue as vocabulary. Returns ranked suggestions, the image ' +
      'quality verdict and the duplicate hash. It never adds items and never claims the document is authentic.',
  })
  async analyse(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('No file was uploaded');
    return this.ocr.analyze(user, id, file);
  }

  @Get(':id/files/:fileId')
  @ApiOperation({ summary: 'Download one of my prescription files (authenticated stream)' })
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('fileId', new ParseUUIDPipe()) fileId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.prescriptions.findOne(user, id);
    const { record, stream } = await this.files.open(id, fileId);
    response.setHeader('Content-Type', record.mimeType);
    response.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(record.originalName)}"`);
    response.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(stream);
  }

  @Delete(':id/files/:fileId')
  @ApiOperation({ summary: 'Delete one of my prescription files' })
  async removeFile(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('fileId', new ParseUUIDPipe()) fileId: string,
  ) {
    await this.prescriptions.requireOwnedForUpload(user, id);
    return this.files.remove(id, fileId);
  }
}
