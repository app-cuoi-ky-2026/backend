import { ApiError } from '@/common/exceptions/api-error';
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import { extname, join } from 'path';

// Thư mục lưu ảnh trên đĩa máy chủ (đã thêm vào .gitignore)
export const UPLOAD_DIR = join(process.cwd(), 'uploads');
// Đường dẫn công khai để app tải ảnh, ví dụ /uploads/abc.jpg
export const UPLOAD_URL_PREFIX = '/uploads/';
export const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/heic': '.heic',
  'image/heif': '.heif',
};

/**
 * Lưu ảnh trên đĩa máy chủ thay vì dịch vụ ngoài: không cần khóa API, không cần Internet.
 * Trả về đường dẫn tương đối (/uploads/<tên file>) để không phụ thuộc IP của máy chạy máy chủ;
 * app tự ghép với địa chỉ máy chủ khi hiển thị.
 */
@Injectable()
export class FileService {
  constructor() {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }

  async uploadFile(file: Express.Multer.File): Promise<string> {
    if (!file) {
      throw ApiError.BadRequest('Không có tệp nào được cung cấp.');
    }
    const ext = ALLOWED_MIME[file.mimetype];
    if (!ext) {
      throw ApiError.BadRequest('Chỉ nhận ảnh JPG, PNG, WEBP hoặc HEIC.');
    }
    if (file.size > MAX_IMAGE_SIZE) {
      throw ApiError.BadRequest('Ảnh tối đa 5 MB.');
    }
    const fileName = `${randomUUID().replace(/-/g, '')}${ext || extname(file.originalname)}`;
    await fs.promises.writeFile(join(UPLOAD_DIR, fileName), file.buffer);
    return `${UPLOAD_URL_PREFIX}${fileName}`;
  }
}
