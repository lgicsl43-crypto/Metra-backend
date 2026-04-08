import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Chat, ChatStatus } from './entities/chat.entity';
import { User } from '../users/entities/user.entity';
import { CreateChatDto } from './dto/create-chat.dto';

@Injectable()
export class ChatsService {
  constructor(
    @InjectRepository(Chat)
    private readonly chatRepo: Repository<Chat>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly config: ConfigService,
  ) {}

  /**
   * Creates or retrieves a chat between two users.
   * User IDs are stored in consistent lexicographic order to
   * satisfy the unique constraint and prevent duplicate chats.
   */
  async createOrRetrieve(requesterId: string, dto: CreateChatDto): Promise<Chat> {
    const { recipientId } = dto;

    if (requesterId === recipientId) {
      throw new BadRequestException('Cannot start a chat with yourself');
    }

    // Verify recipient exists
    const recipient = await this.userRepo.findOne({ where: { id: recipientId } });
    if (!recipient) throw new NotFoundException('Recipient user not found');

    // Enforce consistent ordering — smaller UUID is always user1_id
    const [user1Id, user2Id] =
      requesterId < recipientId
        ? [requesterId, recipientId]
        : [recipientId, requesterId];

    // Return existing chat regardless of status
    const existing = await this.chatRepo.findOne({ where: { user1Id, user2Id } });
    if (existing) return existing;

    // Build expiry timestamp
    const expiryHours = this.config.get<number>('app.chatExpiryHours') ?? 24;
    const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000);

    const chat = this.chatRepo.create({
      user1Id,
      user2Id,
      status: ChatStatus.ACTIVE,
      trustScore: 0,
      expiresAt,
    });

    return this.chatRepo.save(chat);
  }

  /**
   * Lists all chats (any status) for the requesting user,
   * most recently active first.
   */
  async findAllForUser(userId: string): Promise<Chat[]> {
    return this.chatRepo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.user1', 'u1')
      .leftJoinAndSelect('c.user2', 'u2')
      .where('c.user1_id = :userId OR c.user2_id = :userId', { userId })
      .orderBy('COALESCE(c.last_message_at, c.created_at)', 'DESC')
      .getMany();
  }

  async findById(chatId: string): Promise<Chat> {
    const chat = await this.chatRepo.findOne({ where: { id: chatId } });
    if (!chat) throw new NotFoundException('Chat not found');
    return chat;
  }

  /**
   * Asserts the given user is a participant of the chat.
   * Throws ForbiddenException otherwise.
   */
  assertParticipant(chat: Chat, userId: string): void {
    if (chat.user1Id !== userId && chat.user2Id !== userId) {
      throw new ForbiddenException('You are not a participant of this chat');
    }
  }

  async updateTrustScore(chatId: string, newScore: number): Promise<void> {
    await this.chatRepo.update(chatId, { trustScore: newScore });
  }

  async touchLastMessage(chatId: string): Promise<void> {
    await this.chatRepo.update(chatId, { lastMessageAt: new Date() });
  }

  async markExpired(chatId: string): Promise<void> {
    await this.chatRepo.update(chatId, { status: ChatStatus.EXPIRED });
  }

  async markSaved(chatId: string): Promise<void> {
    await this.chatRepo.update(chatId, { status: ChatStatus.SAVED });
  }

  /** Used by the expiry worker */
  async findExpiredActive(): Promise<Chat[]> {
    return this.chatRepo
      .createQueryBuilder('c')
      .where('c.status = :status', { status: ChatStatus.ACTIVE })
      .andWhere('c.expires_at < NOW()')
      .getMany();
  }

  /** Count messages in a chat — used for trust score calculation */
  async countMessages(chatId: string): Promise<number> {
    const result = await this.chatRepo
      .createQueryBuilder('c')
      .leftJoin('c.messages', 'm')
      .select('COUNT(m.id)', 'count')
      .where('c.id = :chatId', { chatId })
      .getRawOne();
    return parseInt(result?.count ?? '0', 10);
  }
}
