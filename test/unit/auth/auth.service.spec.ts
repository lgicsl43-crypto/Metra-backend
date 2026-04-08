import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../../../src/auth/auth.service';
import { User } from '../../../src/users/entities/user.entity';
import { GhostProfile } from '../../../src/ghosts/entities/ghost-profile.entity';
import { SupabaseService } from '../../../src/config/supabase.service';

const mockUserRepo = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

const mockGhostRepo = {
  create: jest.fn(),
  save: jest.fn(),
};

const mockSupabaseAdmin = {
  auth: {
    admin: {
      createUser: jest.fn(),
    },
  },
};

const mockSupabaseService = {
  admin: mockSupabaseAdmin,
};

const mockConfigService = {
  get: jest.fn((key: string) => {
    const map: Record<string, any> = {
      'jwt.secret': 'test_secret',
      'jwt.expiresIn': '30d',
    };
    return map[key];
  }),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(GhostProfile), useValue: mockGhostRepo },
        { provide: SupabaseService, useValue: mockSupabaseService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
  });

  describe('signInAnonymously', () => {
    it('creates a new user and ghost profile when user does not exist', async () => {
      const supabaseUserId = 'aaa-bbb-ccc';

      mockSupabaseAdmin.auth.admin.createUser.mockResolvedValue({
        data: { user: { id: supabaseUserId } },
        error: null,
      });

      mockUserRepo.findOne
        .mockResolvedValueOnce(null)  // username collision check
        .mockResolvedValueOnce(null); // existing user check

      const mockUser: Partial<User> = {
        id: supabaseUserId,
        username: 'silent_ghost_1234',
        isAnonymous: true,
        avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=test',
      };

      mockUserRepo.create.mockReturnValue(mockUser);
      mockUserRepo.save.mockResolvedValue(mockUser);
      mockGhostRepo.create.mockReturnValue({ userId: supabaseUserId });
      mockGhostRepo.save.mockResolvedValue({ userId: supabaseUserId });

      const result = await service.signInAnonymously();

      expect(mockSupabaseAdmin.auth.admin.createUser).toHaveBeenCalledTimes(1);
      expect(mockUserRepo.save).toHaveBeenCalledTimes(1);
      expect(mockGhostRepo.save).toHaveBeenCalledTimes(1);
      expect(result.token).toBeDefined();
      expect(result.user.id).toBe(supabaseUserId);
    });

    it('returns existing user without creating new records', async () => {
      const supabaseUserId = 'existing-user-id';

      mockSupabaseAdmin.auth.admin.createUser.mockResolvedValue({
        data: { user: { id: supabaseUserId } },
        error: null,
      });

      const existingUser: Partial<User> = {
        id: supabaseUserId,
        username: 'existing_ghost_5678',
        isAnonymous: true,
      };

      mockUserRepo.findOne
        .mockResolvedValueOnce(null)          // username collision check
        .mockResolvedValueOnce(existingUser); // user already exists

      const result = await service.signInAnonymously();

      expect(mockUserRepo.save).not.toHaveBeenCalled();
      expect(mockGhostRepo.save).not.toHaveBeenCalled();
      expect(result.user.id).toBe(supabaseUserId);
    });

    it('throws InternalServerErrorException when Supabase Auth fails', async () => {
      mockSupabaseAdmin.auth.admin.createUser.mockResolvedValue({
        data: null,
        error: { message: 'Supabase error' },
      });

      await expect(service.signInAnonymously()).rejects.toThrow(
        'Failed to create anonymous session',
      );
    });
  });
});
