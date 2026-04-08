import {
  Injectable, InternalServerErrorException, Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { SupabaseService } from '../config/supabase.service';
import { User } from '../users/entities/user.entity';
import { GhostProfile } from '../ghosts/entities/ghost-profile.entity';

// Lightweight random username — no extra dependency needed
function generateUsername(): string {
  const adjectives = [
    'silent', 'misty', 'hollow', 'drifting', 'fading',
    'wandering', 'distant', 'echoing', 'fleeting', 'veiled',
  ];
  const nouns = [
    'ghost', 'specter', 'shadow', 'whisper', 'phantom',
    'vapor', 'ember', 'drift', 'echo', 'mirage',
  ];
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${adj}_${noun}_${num}`;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: ConfigService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(GhostProfile)
    private readonly ghostRepo: Repository<GhostProfile>,
  ) {}

  /**
   * Creates an anonymous Supabase Auth user, then syncs a matching
   * row into our `users` table and provisions a ghost profile.
   * Returns the Supabase-issued access token.
   */
  async signInAnonymously(): Promise<{ token: string; user: User }> {
    // 1. Create anonymous session in Supabase Auth
    const { data, error } = await this.supabase.admin.auth.admin.createUser({
      email: undefined,
      // anonymous: true is implicit when no email/password is supplied
      user_metadata: { is_anonymous: true },
    });

    if (error || !data?.user) {
      this.logger.error('Supabase Auth createUser failed', error?.message);
      throw new InternalServerErrorException('Failed to create anonymous session');
    }

    const supabaseUserId = data.user.id;

    // 2. Generate a unique username (retry once on collision)
    let username = generateUsername();
    const exists = await this.userRepo.findOne({ where: { username } });
    if (exists) username = generateUsername();

    // 3. Upsert user row — id matches Supabase Auth UUID so JWTs resolve correctly
    let user = await this.userRepo.findOne({ where: { id: supabaseUserId } });
    if (!user) {
      user = this.userRepo.create({
        id: supabaseUserId,
        username,
        isAnonymous: true,
        avatarUrl: this.defaultAvatarUrl(username),
      });
      await this.userRepo.save(user);

      // 4. Provision ghost profile for new user
      const ghost = this.ghostRepo.create({ userId: user.id });
      await this.ghostRepo.save(ghost);
    }

    // 5. Sign a session token for this user via Supabase Admin
    const { data: sessionData, error: sessionError } =
      await this.supabase.admin.auth.admin.generateLink({
        type: 'magiclink',
        email: `${supabaseUserId}@metra.anon`,
      });

    // Supabase anonymous users don't have email; use a custom JWT instead
    const { JwtService } = await import('@nestjs/jwt');
    // We instantiate a local JwtService here to avoid circular injection
    const jwtService = new JwtService({});
    const token = jwtService.sign(
      { sub: user.id, username: user.username },
      {
        secret: this.config.get<string>('jwt.secret'),
        expiresIn: this.config.get<string>('jwt.expiresIn'),
      },
    );

    return { token, user };
  }

  private defaultAvatarUrl(username: string): string {
    // Uses DiceBear avatars — no storage needed for MVP
    return `https://api.dicebear.com/7.x/bottts/svg?seed=${encodeURIComponent(username)}`;
  }
}
