import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { ChatsController } from '../../../src/chats/chats.controller';
import { ChatsService } from '../../../src/chats/chats.service';
import { JwtAuthGuard } from '../../../src/common/guards/jwt-auth.guard';
import { Chat, ChatStatus } from '../../../src/chats/entities/chat.entity';
import { User } from '../../../src/users/entities/user.entity';
import { GlobalExceptionFilter } from '../../../src/common/filters/global-exception.filter';

// ── Helpers ───────────────────────────────────────────────────────────────────

const JWT_SECRET = 'chat_integration_secret';

function signToken(jwtService: JwtService, userId: string): string {
  return jwtService.sign(
    { sub: userId, username: 'test_ghost' },
    { secret: JWT_SECRET, expiresIn: '1h' },
  );
}

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockChatRepo = {
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  createQueryBuilder: jest.fn(),
};

const mockUserRepo = {
  findOne: jest.fn(),
};

const mockConfigService = {
  get: jest.fn((key: string) => {
    const map: Record<string, any> = {
      'jwt.secret': JWT_SECRET,
      'jwt.expiresIn': '1h',
      'app.chatExpiryHours': 24,
    };
    return map[key];
  }),
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('Chats Integration', () => {
  let app: INestApplication;
  let jwtService: JwtService;
  const currentUserId = 'aaaa-user-1111';
  const recipientId = 'bbbb-user-2222';

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [ChatsController],
      providers: [
        ChatsService,
        { provide: getRepositoryToken(Chat), useValue: mockChatRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: ConfigService, useValue: mockConfigService },
        JwtService,
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: any) => {
          // Inject the authenticated user directly from the token
          const req = ctx.switchToHttp().getRequest();
          req.user = { id: currentUserId, username: 'test_ghost' };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    jwtService = moduleRef.get<JwtService>(JwtService);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/chats', () => {
    it('200 — returns existing chat when one already exists', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: recipientId });
      const existing: Partial<Chat> = {
        id: 'existing-chat',
        user1Id: currentUserId,
        user2Id: recipientId,
        status: ChatStatus.ACTIVE,
        trustScore: 10,
        expiresAt: new Date(Date.now() + 86400000),
        createdAt: new Date(),
      };
      mockChatRepo.findOne.mockResolvedValue(existing);

      const res = await request(app.getHttpServer())
        .post('/api/v1/chats')
        .send({ recipientId })
        .expect(200);

      expect(res.body.id).toBe('existing-chat');
      expect(mockChatRepo.save).not.toHaveBeenCalled();
    });

    it('200 — creates and returns a new chat', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: recipientId });
      mockChatRepo.findOne.mockResolvedValue(null);

      const newChat: Partial<Chat> = {
        id: 'new-chat-id',
        user1Id: currentUserId,
        user2Id: recipientId,
        status: ChatStatus.ACTIVE,
        trustScore: 0,
        expiresAt: new Date(Date.now() + 86400000),
        createdAt: new Date(),
      };
      mockChatRepo.create.mockReturnValue(newChat);
      mockChatRepo.save.mockResolvedValue(newChat);

      const res = await request(app.getHttpServer())
        .post('/api/v1/chats')
        .send({ recipientId })
        .expect(200);

      expect(res.body.id).toBe('new-chat-id');
      expect(res.body.trustScore).toBe(0);
      expect(mockChatRepo.save).toHaveBeenCalledTimes(1);
    });

    it('400 — rejects when recipientId is not a valid UUID', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/chats')
        .send({ recipientId: 'not-a-uuid' })
        .expect(400);
    });

    it('400 — rejects when user tries to chat with themselves', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/chats')
        .send({ recipientId: currentUserId })
        .expect(400);
    });
  });

  describe('GET /api/v1/chats', () => {
    it('200 — returns list of chats for authenticated user', async () => {
      const qb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([
          {
            id: 'c1', user1Id: currentUserId, user2Id: recipientId,
            status: ChatStatus.ACTIVE, trustScore: 5,
            user1: { id: currentUserId, username: 'me' },
            user2: { id: recipientId, username: 'them', avatarUrl: null },
            createdAt: new Date(),
          },
        ]),
      };
      mockChatRepo.createQueryBuilder.mockReturnValue(qb);

      const res = await request(app.getHttpServer())
        .get('/api/v1/chats')
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].id).toBe('c1');
      // Should expose the other participant, not the requester
      expect(res.body[0].participant.id).toBe(recipientId);
    });
  });
});
