import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { TransactionService } from './transaction.service';

// Hẹn giờ giao dịch: mỗi phút quét các giao dịch quá hạn (hủy, không đến, xác nhận hoàn thành)
@Injectable()
export class TransactionCron {
  private readonly logger = new Logger(TransactionCron.name);
  private running = false; // tránh hai lượt quét chồng nhau trong cùng một tiến trình

  constructor(private readonly txnService: TransactionService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handle(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const r = await this.txnService.runExpiry();
      if (r.cancelAccepted || r.noShowCancelled || r.autoCompleted) {
        this.logger.log(`Hết hạn tự động: ${JSON.stringify(r)}`);
      }
    } catch (err) {
      this.logger.error(
        `Quét giao dịch quá hạn thất bại: ${err instanceof Error ? err.message : err}`,
      );
    } finally {
      this.running = false;
    }
  }
}
