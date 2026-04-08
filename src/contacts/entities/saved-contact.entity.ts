import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, ManyToOne, JoinColumn, Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Chat } from '../../chats/entities/chat.entity';

@Entity('saved_contacts')
@Index(['saverId', 'savedUserId'], { unique: true })
export class SavedContact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'saver_id', type: 'uuid' })
  saverId: string;

  @Index()
  @Column({ name: 'saved_user_id', type: 'uuid' })
  savedUserId: string;

  @Column({ name: 'chat_id', type: 'uuid' })
  chatId: string;

  @Column({ name: 'nickname', type: 'varchar', length: 50, nullable: true })
  nickname: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne(() => User, (u) => u.savedContacts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'saver_id' })
  saver: User;

  @ManyToOne(() => User, (u) => u.savedByContacts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'saved_user_id' })
  savedUser: User;

  @ManyToOne(() => Chat, (c) => c.savedContacts, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'chat_id' })
  chat: Chat;
}
