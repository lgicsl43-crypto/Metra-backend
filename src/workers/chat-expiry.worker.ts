import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ChatsService } from '../chats/chats.service';
import { MessagesGateway } from '../messages/messages.gateway';

@Injectable()
export class ChatExpiryWorker {
  private readonly logger = new Logger(ChatExpiryWorker.name);
  private isRunning = false; // Prevent overlapping runs (idempotency)

  constructor(
    private readonly chatsService: ChatsService,
    // Gateway is optional — worker still functions without WS (e.g. in tests)
    @Optional() private readonly messagesGateway: MessagesGateway,
  ) {}

  /**
   * Runs every 5 minutes.
   * Finds all active chats where expires_at < NOW() and marks them expired.
   * Notifies connected clients via WebSocket.
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async expireStaleChats(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Expiry job already running — skipping this tick');
      return;
    }

    this.isRunning = true;
    try {
      const staleChats = await this.chatsService.findExpiredActive();

      if (staleChats.length === 0) {
        return;
      }

      this.logger.log(`Expiring ${staleChats.length} stale chat(s)`);

      for (const chat of staleChats) {
        try {
          // Mark expired — idempotent: UPDATE WHERE status = 'active'
          await this.chatsService.markExpired(chat.id);

          // Notify connected participants if gateway is available
          if (this.messagesGateway) {
            this.messagesGateway.notifyChatExpired(chat.id);
          }
        } catch (err) {
          // Log per-chat failures without stopping the batch
          this.logger.error(`Failed to expire chat ${chat.id}: ${err.message}`);
        }
      }

      this.logger.log(`Expiry run complete — ${staleChats.length} chat(s) expired`);
    } catch (err) {
      this.logger.error(`Expiry worker error: ${err.message}`, err.stack);
    } finally {
      this.isRunning = false;
    }
  }
}
