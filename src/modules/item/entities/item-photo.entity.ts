import { BaseEntity } from '@Common/interfaces/base-entity.interface';

// Một ảnh của bài đăng; sortOrder = 0 là ảnh đại diện
export class ItemPhoto implements BaseEntity {
  _id: string;
  itemId: string;
  url: string;
  sortOrder: number;
}
