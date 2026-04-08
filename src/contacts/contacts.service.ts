import {
  Injectable, ConflictException, BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SavedContact } from './entities/saved-contact.entity';
import { ChatsService } from '../chats/chats.service';
import { SaveContactDto } from './dto/save-contact.dto';

@Injectable()
export class ContactsService {
  constructor(
    @InjectRepository(SavedContact)
    private readonly savedContactRepo: Repository<SavedContact>,
    private readonly chatsService: ChatsService,
  ) {}

  async save(saverId: string, dto: SaveContactDto): Promise<SavedContact> {
    const chat = await this.chatsService.findById(dto.chatId);

    // Ensure requester is a participant
    this.chatsService.assertParticipant(chat, saverId);

    // Determine who the other participant is
    const savedUserId = chat.user1Id === saverId ? chat.user2Id : chat.user1Id;

    // Prevent duplicate saved contacts
    const existing = await this.savedContactRepo.findOne({
      where: { saverId, savedUserId },
    });
    if (existing) {
      throw new ConflictException('Contact already saved');
    }

    // Persist the saved contact record
    const contact = this.savedContactRepo.create({
      saverId,
      savedUserId,
      chatId: chat.id,
      nickname: dto.nickname ?? null,
    });
    const saved = await this.savedContactRepo.save(contact);

    // Mark the chat as saved so it is excluded from expiry
    await this.chatsService.markSaved(chat.id);

    return saved;
  }

  async findAllForUser(saverId: string): Promise<SavedContact[]> {
    return this.savedContactRepo.find({
      where: { saverId },
      relations: ['savedUser', 'chat'],
      order: { createdAt: 'DESC' },
    });
  }
}
