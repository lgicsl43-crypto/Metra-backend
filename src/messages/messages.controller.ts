import {
  Controller, Post, Get, Body, Param, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { MessagesService } from './messages.service';
import { SendMessageDto } from './dto/send-message.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';

@UseGuards(JwtAuthGuard)
@Controller('messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  /**
   * POST /messages
   * REST fallback for sending messages (WebSocket is primary).
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async send(@Body() dto: SendMessageDto, @CurrentUser() user: User) {
    return this.messagesService.send(user.id, dto);
  }

  /**
   * GET /messages/:chatId
   * Retrieve message history for a chat.
   */
  @Get(':chatId')
  async findByChatId(@Param('chatId') chatId: string, @CurrentUser() user: User) {
    return this.messagesService.findByChatId(chatId, user.id);
  }
}
