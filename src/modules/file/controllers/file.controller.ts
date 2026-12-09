import { Controller, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileService, MAX_IMAGE_SIZE } from '../services/file.service';
import { ApiBody, ApiConsumes, ApiOperation } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Auth } from '@/common/decorators/auth.decorator';

@Auth()
@Controller('file')
export class FileController {
  constructor(private readonly fileService: FileService) {}

  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @ApiOperation({
    summary: 'Tải một ảnh lên máy chủ',
    description: 'data là đường dẫn tương đối, ví dụ /uploads/abc.jpg. Ảnh tối đa 5 MB.',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @Post('image/upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_SIZE } }))
  async uploadFile(@UploadedFile() file: Express.Multer.File) {
    return this.fileService.uploadFile(file);
  }
}
