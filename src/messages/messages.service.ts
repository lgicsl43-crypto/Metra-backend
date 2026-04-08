import {
  Injectable, ForbiddenException, BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Message } from './entities/message.entity';
import { ChatsService } from '../chats/chats.service';
import { TrustService } from '../trust/trust.service';
import { ChatStatus } from '../chats/entities/chat.entity';
import { SendMessageDto } from './dto/send-message.dto';

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message)
    private readonly messageRepo: Repository<Message>,
    private readonly chatsService: ChatsService,
    private readonly trustService: TrustService,
  ) {}

  async send(senderId: string, dto: SendMessageDto): Promise<Message> {
    const chat = await this.chatsService.findById(dto.chatId);

    // Guard: only participants can send
    this.chatsService.assertParticipant(chat, senderId);

    // Guard: expired chats are read-only
    if (chat.status === ChatStatus.EXPIRED) {
      throw new BadRequestException('This chat has expired');
    }

    // Persist message
    const message = this.messageRepo.create({
      chatId: chat.id,
      senderId,
      content: dto.content,
    });
    const saved = await this.messageRepo.save(message);

    // Update last_message_at
    await this.chatsService.touchLastMessage(chat.id);

    // Recalculate and persist trust score
    const messageCount = await this.chatsService.countMessages(chat.id);
    const chatAgeMinutes = Math.floor(
      (Date.now() - chat.createdAt.getTime()) / 60000,
    );
    const newScore = this.trustService.calculate({
      currentScore: chat.trustScore,
      messageCount,
      chatAgeMinutes,
    });
    await this.chatsService.updateTrustScore(chat.id, newScore);

    return saved;
  }

  async findByChatId(chatId: string, requesterId: string): Promise<Message[]> {
    const chat = await this.chatsService.findById(chatId);
    this.chatsService.assertParticipant(chat, requesterId);

    return this.messageRepo.find({
      where: { chatId },
      order: { createdAt: 'ASC' },
    });
  }
}
