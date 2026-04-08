import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, UpdateDateColumn,
  ManyToOne, OneToMany, JoinColumn, Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Message } from '../../messages/entities/message.entity';
import { SavedContact } from '../../contacts/entities/saved-contact.entity';

export enum ChatStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  SAVED = 'saved',
}

@Entity('chats')
@Index(['user1Id', 'user2Id'], { unique: true })
export class Chat {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user1_id', type: 'uuid' })
  user1Id: string;

  @Column({ name: 'user2_id', type: 'uuid' })
  user2Id: string;

  @Index()
  @Column({ type: 'enum', enum: ChatStatus, default: ChatStatus.ACTIVE })
  status: ChatStatus;

  @Column({ name: 'trust_score', type: 'int', default: 0 })
  trustScore: number;

  @Index()
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt: Date;

  @Column({ name: 'last_message_at', type: 'timestamptz', nullable: true })
  lastMessageAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne(() => User, (u) => u.chatsAsUser1, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user1_id' })
  user1: User;

  @ManyToOne(() => User, (u) => u.chatsAsUser2, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user2_id' })
  user2: User;

  @OneToMany(() => Message, (m) => m.chat)
  messages: Message[];

  @OneToMany(() => SavedContact, (sc) => sc.chat)
  savedContacts: SavedContact[];
}
