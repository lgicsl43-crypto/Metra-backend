import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, UpdateDateColumn,
  OneToOne, OneToMany,
} from 'typeorm';
import { GhostProfile } from '../../ghosts/entities/ghost-profile.entity';
import { Chat } from '../../chats/entities/chat.entity';
import { SavedContact } from '../../contacts/entities/saved-contact.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  username: string;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string;

  @Column({ name: 'is_anonymous', type: 'boolean', default: true })
  isAnonymous: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToOne(() => GhostProfile, (g) => g.user)
  ghostProfile: GhostProfile;

  @OneToMany(() => Chat, (c) => c.user1)
  chatsAsUser1: Chat[];

  @OneToMany(() => Chat, (c) => c.user2)
  chatsAsUser2: Chat[];

  @OneToMany(() => SavedContact, (sc) => sc.saver)
  savedContacts: SavedContact[];

  @OneToMany(() => SavedContact, (sc) => sc.savedUser)
  savedByContacts: SavedContact[];
}
