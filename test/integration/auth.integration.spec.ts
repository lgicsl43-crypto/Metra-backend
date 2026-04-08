import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthController } from '../../../src/auth/auth.controller';
import { AuthService } from '../../../src/auth/auth.service';
import { User } from '../../../src/users/entities/user.entity';
import { GhostProfile } from '../../../src/ghosts/entities/ghost-profile.entity';
import { SupabaseService } from '../../../src/config/supabase.service';
import { GlobalExceptionFilter } from '../../../src/common/filters/global-exception.filter';

// ── Mocks ────────────────────────────────────────────────────────────────────

const mockUserRepo = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};

const mockGhostRepo = {
  create: jest.fn(),
  save: jest.fn(),
};

const mockSupabaseService = {
  admin: {
    auth: {
      admin: {
        createUser: jest.fn(),
      },
    },
  },
};

const mockConfigService = {
  get: jest.fn((key: string) => {
    const map: Record<string, any> = {
      'jwt.secret': 'integration_test_secret',
      'jwt.expiresIn': '30d',
    };
    return map[key];
  }),
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Auth Integration — POST /api/v1/auth/anonymous', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: getRepositoryToken(GhostProfile), useValue: mockGhostRepo },
        { provide: SupabaseService, useValue: mockSupabaseService },
        { provide: ConfigService, useValue: mockConfigService },
        JwtService,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('201 — returns token and user for a new anonymous user', async () => {
    const supabaseUserId = 'integration-uuid-001';

    mockSupabaseService.admin.auth.admin.createUser.mockResolvedValue({
      data: { user: { id: supabaseUserId } },
      error: null,
    });

    mockUserRepo.findOne
      .mockResolvedValueOnce(null)  // username collision check
      .mockResolvedValueOnce(null); // existing user check

    const mockUser: Partial<User> = {
      id: supabaseUserId,
      username: 'drifting_specter_4321',
      isAnonymous: true,
      avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=drifting_specter_4321',
    };

    mockUserRepo.create.mockReturnValue(mockUser);
    mockUserRepo.save.mockResolvedValue(mockUser);
    mockGhostRepo.create.mockReturnValue({ userId: supabaseUserId });
    mockGhostRepo.save.mockResolvedValue({ userId: supabaseUserId });

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/anonymous')
      .expect(201);

    expect(response.body).toHaveProperty('token');
    expect(response.body).toHaveProperty('user');
    expect(response.body.user.id).toBe(supabaseUserId);
    expect(response.body.user.isAnonymous).toBe(true);
    expect(typeof response.body.token).toBe('string');
    expect(response.body.token.split('.').length).toBe(3); // valid JWT structure
  });

  it('500 — returns structured error when Supabase Auth fails', async () => {
    mockSupabaseService.admin.auth.admin.createUser.mockResolvedValue({
      data: null,
      error: { message: 'Auth provider unavailable' },
    });

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/anonymous')
      .expect(500);

    expect(response.body).toHaveProperty('statusCode', 500);
    expect(response.body).toHaveProperty('timestamp');
  });
});
