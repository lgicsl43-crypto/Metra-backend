import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SavedContact } from './entities/saved-contact.entity';
import { ContactsService } from './contacts.service';
import { ContactsController } from './contacts.controller';
import { ChatsModule } from '../chats/chats.module';

@Module({
  imports: [TypeOrmModule.forFeature([SavedContact]), ChatsModule],
  controllers: [ContactsController],
  providers: [ContactsService],
})
export class ContactsModule {}
