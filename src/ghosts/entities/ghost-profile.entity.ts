import {
  Entity, PrimaryGeneratedColumn, Column,
  CreateDateColumn, UpdateDateColumn,
  OneToOne, JoinColumn, Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum VisibilityStatus {
  VISIBLE = 'visible',
  HIDDEN = 'hidden',
  GHOST = 'ghost',
}

@Entity('ghost_profiles')
export class GhostProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid', unique: true })
  userId: string;

  @Column({ name: 'display_name', type: 'varchar', length: 50, nullable: true })
  displayName: string;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl: string;

  @Index()
  @Column({
    name: 'visibility_status',
    type: 'enum',
    enum: VisibilityStatus,
    default: VisibilityStatus.VISIBLE,
  })
  visibilityStatus: VisibilityStatus;

  @Index()
  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  latitude: number;

  @Index()
  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  longitude: number;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToOne(() => User, (u) => u.ghostProfile)
  @JoinColumn({ name: 'user_id' })
  user: User;
}
