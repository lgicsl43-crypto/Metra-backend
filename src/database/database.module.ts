import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { User } from '../users/entities/user.entity';
import { GhostProfile } from '../ghosts/entities/ghost-profile.entity';
import { Chat } from '../chats/entities/chat.entity';
import { Message } from '../messages/entities/message.entity';
import { SavedContact } from '../contacts/entities/saved-contact.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        url: config.get<string>('database.url'),
        entities: [User, GhostProfile, Chat, Message, SavedContact],
        migrations: [__dirname + '/migrations/*{.ts,.js}'],
        // Never true in production — use migration:run
        synchronize: false,
        logging: config.get<string>('app.nodeEnv') !== 'production',
        ssl: { rejectUnauthorized: false }, // Required for Supabase
        extra: {
          max: 10, // Supabase free tier: 15 max connections
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 5000,
        },
      }),
    }),
  ],
})
export class DatabaseModule {}
