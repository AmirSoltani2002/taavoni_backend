import {
  RequireAction,
  checkAction,
  restricted,
} from '../access-management/actions';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Request,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { UserDocService } from './user-doc.service';
import { CreateUserDocDto } from './dto/create-user-doc.dto';
import { UpdateUserDocDto } from './dto/update-user-doc.dto';
import { Roles } from 'src/auth/roles.decorator';
import { UsersService } from 'src/users/users.service';
import { FilesInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as fs from 'fs';
import * as path from 'path';
import { randomUUID } from 'crypto';
import { finished } from 'stream/promises';
import archiver from 'archiver';
import type { Request as ExpressRequest, Response } from 'express';

const uploadPath = './uploads/userdocs/';
const ADMIN_TYPES = new Set(['admin', 'system']);
const ARCHIVE_SUFFIX = '-documents.zip';
const uploadInterceptor = FilesInterceptor('file', 20, {
  storage: diskStorage({
    destination: uploadPath,
    filename: (_req, file, callback) => {
      callback(null, `${randomUUID()}-${path.basename(file.originalname)}`);
    },
  }),
});

type Account = {
  id: number;
  type?: string | null;
};

type AuthenticatedRequest = ExpressRequest & {
  user: Account;
};

@Controller('user-doc')
export class UserDocController {
  constructor(
    private readonly userDocService: UserDocService,
    private readonly usersService: UsersService,
  ) {
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
  }

  private assertDocumentAccess(
    actor: Account,
    owner: Account,
    detail?: string | null,
  ) {
    const isOwner = +actor.id === owner.id;
    const isAdminManagingInvestor =
      ADMIN_TYPES.has(actor.type ?? '') &&
      (detail === 'profile-image' || !ADMIN_TYPES.has(owner.type ?? ''));

    if (!isOwner && !isAdminManagingInvestor) {
      throw new ForbiddenException(
        'You do not have access to this user document',
      );
    }
  }

  private checkWrite(actor: Account, owner: Account, detail?: string | null) {
    this.assertDocumentAccess(actor, owner, detail);
    if (actor.id === owner.id || actor.type !== 'admin') return;
    if (owner.type === 'system') throw new ForbiddenException();
    if (detail === 'profile-image') {
      checkAction(
        actor,
        owner.type === 'admin' ? 'admins.manage' : 'users.manage',
      );
    } else {
      checkAction(actor, 'documents.manage');
    }
  }

  private async removeFile(filePath?: string) {
    if (!filePath) return;
    try {
      await fs.promises.unlink(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.error('Unable to remove user document', error);
      }
    }
  }

  private async storeFiles(files: Express.Multer.File[]) {
    if (files.length === 1) {
      return files[0].filename;
    }

    const filename = `${randomUUID()}${ARCHIVE_SUFFIX}`;
    const archivePath = path.join(uploadPath, filename);
    const output = fs.createWriteStream(archivePath);
    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', (error) => output.destroy(error));
    archive.on('warning', (error) => output.destroy(error));
    archive.pipe(output);

    const names = new Set<string>();
    for (const file of files) {
      const originalName =
        path.basename(file.originalname.replace(/\\/g, '/')) || 'file';
      const extension = path.extname(originalName);
      const stem = originalName.slice(0, -extension.length || undefined);
      let entryName = originalName;
      let duplicate = 2;
      while (names.has(entryName)) {
        entryName = `${stem} (${duplicate++})${extension}`;
      }
      names.add(entryName);
      archive.file(file.path, { name: entryName });
    }

    try {
      await Promise.all([archive.finalize(), finished(output)]);
      await Promise.all(files.map((file) => this.removeFile(file.path)));
      return filename;
    } catch (error) {
      archive.abort();
      output.destroy();
      await this.removeFile(archivePath);
      throw error;
    }
  }

  @UseInterceptors()
  @Get('profile')
  findMy(
    @Request() req: AuthenticatedRequest,
    @Query('detail') detail?: string,
  ) {
    return this.userDocService.findAllByUser(+req.user.id, detail);
  }

  @Get('download/:fileId')
  async downloadFile(
    @Param('fileId') fileId: number,
    @Request() req: AuthenticatedRequest,
    @Res() res: Response,
  ) {
    const fileDoc = await this.userDocService.findOne(+fileId);
    if (fileDoc.detail !== 'profile-image') {
      this.assertDocumentAccess(req.user, fileDoc.user, fileDoc.detail);
    }
    const filePath = path.join(uploadPath, fileDoc.document);
    const downloadName = fileDoc.document.endsWith(ARCHIVE_SUFFIX)
      ? `${fileDoc.detail || 'document'}.zip`
      : fileDoc.document;
    res.download(filePath, downloadName, (err) => {
      if (err) {
        console.log(err);
        res.status(404).send('File not found');
      }
    });
  }

  @Roles(['admin', 'system'])
  @Get('user/:id')
  findAllByUser(@Param('id') id: string, @Query('detail') detail?: string) {
    return this.userDocService.findAllByUser(+id, detail);
  }

  @UseInterceptors(uploadInterceptor)
  @Post()
  async create(
    @Body() createUserDocDto: CreateUserDocDto,
    @UploadedFiles() files: Express.Multer.File[],
    @Request() req: AuthenticatedRequest,
  ) {
    if (!files?.length) throw new BadRequestException('No File is Sent');
    let storedFilename: string | undefined;
    try {
      const owner = await this.usersService.findOne(createUserDocDto.userId);
      if (!owner) {
        throw new NotFoundException('User is not found');
      }
      this.checkWrite(req.user, owner, createUserDocDto.detail);
      if (createUserDocDto.detail === 'profile-image' && files.length > 1) {
        throw new BadRequestException('A profile image must contain one file');
      }
      storedFilename = await this.storeFiles(files);
      createUserDocDto.document = storedFilename;
      return await this.userDocService.create(
        createUserDocDto,
        ADMIN_TYPES.has(req.user.type ?? '') &&
          (owner.id === req.user.id ||
            !restricted(req.user, 'documents.verify')),
      );
    } catch (error) {
      await Promise.all(files.map((file) => this.removeFile(file.path)));
      if (storedFilename && files.length > 1) {
        await this.removeFile(path.join(uploadPath, storedFilename));
      }
      throw error;
    }
  }

  @Roles(['admin', 'system'])
  @Get()
  findAll(@Query('detail') detail?: string) {
    return this.userDocService.findAll(detail);
  }

  @Roles(['admin', 'system'])
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.userDocService.findOne(+id);
  }

  @Roles(['admin', 'system'])
  @RequireAction('documents.verify')
  @Patch(':id/verify')
  async verify(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    if (req.user.type === 'admin') {
      const document = await this.userDocService.findOne(+id);
      if (document && ADMIN_TYPES.has(document.user.type ?? '')) {
        throw new ForbiddenException();
      }
    }
    return this.userDocService.verify(+id);
  }

  @UseInterceptors(uploadInterceptor)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() updateUserDocDto: UpdateUserDocDto,
    @Request() req: AuthenticatedRequest,
    @UploadedFiles() files?: Express.Multer.File[],
  ) {
    let storedFilename: string | undefined;
    try {
      const existingDocument = await this.userDocService.findOne(+id);
      this.checkWrite(req.user, existingDocument.user, existingDocument.detail);
      if (
        updateUserDocDto.userId !== undefined &&
        updateUserDocDto.userId !== existingDocument.userId
      ) {
        throw new BadRequestException('Document ownership cannot be changed');
      }
      if (updateUserDocDto.detail !== undefined) {
        this.checkWrite(
          req.user,
          existingDocument.user,
          updateUserDocDto.detail,
        );
      }
      if (files?.length) {
        if (
          files.length > 1 &&
          (existingDocument.detail === 'profile-image' ||
            updateUserDocDto.detail === 'profile-image')
        ) {
          throw new BadRequestException(
            'A profile image must contain one file',
          );
        }
        storedFilename = await this.storeFiles(files);
        updateUserDocDto.document = storedFilename;
      }
      const updatedDocument = await this.userDocService.update(
        +id,
        restricted(req.user, 'documents.verify') &&
          existingDocument.userId !== req.user.id
          ? { ...updateUserDocDto, validation: false }
          : updateUserDocDto,
        !ADMIN_TYPES.has(req.user.type ?? ''),
      );
      if (files?.length) {
        await this.removeFile(path.join(uploadPath, existingDocument.document));
      }
      return updatedDocument;
    } catch (error) {
      await Promise.all(files?.map((file) => this.removeFile(file.path)) ?? []);
      if (storedFilename && files && files.length > 1) {
        await this.removeFile(path.join(uploadPath, storedFilename));
      }
      throw error;
    }
  }

  @Delete(':id')
  async remove(@Param('id') id: number, @Request() req: AuthenticatedRequest) {
    const existingDocument = await this.userDocService.findOne(+id);
    this.checkWrite(req.user, existingDocument.user, existingDocument.detail);
    return this.userDocService.remove(+id);
  }
}
