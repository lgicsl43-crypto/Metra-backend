import {
  Controller, Post, Get, Body, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ChatsService } from './chats.service';
import { CreateChatDto } from './dto/create-chat.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';

@UseGuards(JwtAuthGuard)
@Controller('chats')
export class ChatsController {
  constructor(private readonly chatsService: ChatsService) {}

  /**
   * POST /chats
   * Creates a new chat or returns the existing one between the two users.
   */
  @Post()
  @HttpCode(HttpStatus.OK)
  async createOrRetrieve(@Body() dto: CreateChatDto, @CurrentUser() user: User) {
    const chat = await this.chatsService.createOrRetrieve(user.id, dto);
    return this.serialize(chat, user.id);
  }

  /**
   * GET /chats
   * Returns all chats for the authenticated user.
   */
  @Get()
  async findAll(@CurrentUser() user: User) {
    const chats = await this.chatsService.findAllForUser(user.id);
    return chats.map((c) => this.serialize(c, user.id));
  }

  private serialize(chat: any, currentUserId: string) {
    return {
      id: chat.id,
      status: chat.status,
      trustScore: chat.trustScore,
      expiresAt: chat.expiresAt,
      lastMessageAt: chat.lastMessageAt,
      createdAt: chat.createdAt,
      // Surface the other participant, not yourself
      participant:
        chat.user1 && chat.user2
          ? chat.user1Id === currentUserId
            ? { id: chat.user2.id, username: chat.user2.username, avatarUrl: chat.user2.avatarUrl }
            : { id: chat.user1.id, username: chat.user1.username, avatarUrl: chat.user1.avatarUrl }
          : null,
    };
  }
}
