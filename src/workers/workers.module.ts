import { Module } from '@nestjs/common';
import { ChatExpiryWorker } from './chat-expiry.worker';
import { ChatsModule } from '../chats/chats.module';
import { MessagesModule } from '../messages/messages.module';

@Module({
  imports: [ChatsModule, MessagesModule],
  providers: [ChatExpiryWorker],
})
export class WorkersModule {}
