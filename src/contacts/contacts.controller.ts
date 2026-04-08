import {
  Controller, Post, Get, Body, UseGuards, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ContactsService } from './contacts.service';
import { SaveContactDto } from './dto/save-contact.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';

@UseGuards(JwtAuthGuard)
@Controller('contacts')
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  /**
   * POST /contacts/save
   * Saves the other participant of a chat as a contact.
   * Also marks the chat status as 'saved' (exempt from expiry).
   */
  @Post('save')
  @HttpCode(HttpStatus.CREATED)
  async save(@Body() dto: SaveContactDto, @CurrentUser() user: User) {
    const contact = await this.contactsService.save(user.id, dto);
    return {
      id: contact.id,
      savedUserId: contact.savedUserId,
      chatId: contact.chatId,
      nickname: contact.nickname,
      createdAt: contact.createdAt,
    };
  }

  /**
   * GET /contacts
   * Returns all saved contacts for the authenticated user.
   */
  @Get()
  async findAll(@CurrentUser() user: User) {
    const contacts = await this.contactsService.findAllForUser(user.id);
    return contacts.map((c) => ({
      id: c.id,
      nickname: c.nickname,
      createdAt: c.createdAt,
      savedUser: c.savedUser
        ? { id: c.savedUser.id, username: c.savedUser.username, avatarUrl: c.savedUser.avatarUrl }
        : null,
      chat: c.chat ? { id: c.chat.id, trustScore: c.chat.trustScore } : null,
    }));
  }
}
