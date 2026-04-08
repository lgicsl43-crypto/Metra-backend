import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MessagesController } from '../../../src/messages/messages.controller';
import { MessagesService } from '../../../src/messages/messages.service';
import { JwtAuthGuard } from '../../../src/common/guards/jwt-auth.guard';
import { Message, MessageStatus } from '../../../src/messages/entities/message.entity';
import { ChatsService } from '../../../src/chats/chats.service';
import { TrustService } from '../../../src/trust/trust.service';
import { Chat, ChatStatus } from '../../../src/chats/entities/chat.entity';
import { GlobalExceptionFilter } from '../../../src/common/filters/global-exception.filter';
import { BadRequestException, ForbiddenException } from '@nestjs/common';

const currentUserId = 'sender-user-uuid';
const chatId = 'active-chat-uuid';

const mockMessageRepo = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const mockChatsService = {
  findById: jest.fn(),
  assertParticipant: jest.fn(),
  touchLastMessage: jest.fn(),
  countMessages: jest.fn(),
  updateTrustScore: jest.fn(),
};

const mockTrustService = {
  calculate: jest.fn().mockReturnValue(5),
};

describe('Messages Integration — REST fallback', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({
      controllers: [MessagesController],
      providers: [
        MessagesService,
        { provide: getRepositoryToken(Message), useValue: mockMessageRepo },
        { provide: ChatsService, useValue: mockChatsService },
        { provide: TrustService, useValue: mockTrustService },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: any) => {
          ctx.switchToHttp().getRequest().user = { id: currentUserId };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  afterAll(() => app.close());
  beforeEach(() => jest.clearAllMocks());

  describe('POST /api/v1/messages', () => {
    it('201 — persists and returns the sent message', async () => {
      const activeChat: Partial<Chat> = {
        id: chatId, user1Id: currentUserId, user2Id: 'other-uuid',
        status: ChatStatus.ACTIVE, trustScore: 0, createdAt: new Date(),
      };

      mockChatsService.findById.mockResolvedValue(activeChat);
      mockChatsService.assertParticipant.mockReturnValue(undefined);
      mockChatsService.countMessages.mockResolvedValue(1);

      const savedMsg: Partial<Message> = {
        id: 'msg-uuid-1', chatId, senderId: currentUserId,
        content: 'Hello world', status: MessageStatus.SENT, createdAt: new Date(),
      };
      mockMessageRepo.create.mockReturnValue(savedMsg);
      mockMessageRepo.save.mockResolvedValue(savedMsg);

      const res = await request(app.getHttpServer())
        .post('/api/v1/messages')
        .send({ chatId, content: 'Hello world' })
        .expect(201);

      expect(res.body.id).toBe('msg-uuid-1');
      expect(res.body.content).toBe('Hello world');
      expect(mockChatsService.touchLastMessage).toHaveBeenCalledWith(chatId);
      expect(mockChatsService.updateTrustScore).toHaveBeenCalledWith(chatId, 5);
    });

    it('400 — rejects empty content', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .send({ chatId, content: '' })
        .expect(400);
    });

    it('400 — rejects missing chatId', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .send({ content: 'No chat ID' })
        .expect(400);
    });

    it('400 — rejects when chat is expired', async () => {
      mockChatsService.findById.mockResolvedValue({
        id: chatId, status: ChatStatus.EXPIRED,
        user1Id: currentUserId, user2Id: 'other',
        createdAt: new Date(),
      });
      mockChatsService.assertParticipant.mockReturnValue(undefined);
      mockChatsService.findById.mockResolvedValue({
        id: chatId, status: ChatStatus.EXPIRED,
        user1Id: currentUserId, user2Id: 'other',
        createdAt: new Date(),
      });

      // MessagesService throws BadRequestException which surfaces as 400
      mockMessageRepo.create.mockImplementation(() => { throw new BadRequestException('Chat expired'); });

      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .send({ chatId, content: 'Ghost message' })
        .expect(400);
    });

    it('403 — rejects non-participant sender', async () => {
      mockChatsService.findById.mockResolvedValue({
        id: chatId, status: ChatStatus.ACTIVE,
        user1Id: 'someone-else', user2Id: 'another-person',
        createdAt: new Date(),
      });
      mockChatsService.assertParticipant.mockImplementation(() => {
        throw new ForbiddenException('Not a participant');
      });

      await request(app.getHttpServer())
        .post('/api/v1/messages')
        .send({ chatId, content: 'Intruder message' })
        .expect(403);
    });
  });

  describe('GET /api/v1/messages/:chatId', () => {
    it('200 — returns message history', async () => {
      mockChatsService.findById.mockResolvedValue({
        id: chatId, user1Id: currentUserId, user2Id: 'other',
        status: ChatStatus.ACTIVE, createdAt: new Date(),
      });
      mockChatsService.assertParticipant.mockReturnValue(undefined);

      const msgs = [
        { id: 'm1', content: 'Hi', createdAt: new Date() },
        { id: 'm2', content: 'Hey', createdAt: new Date() },
      ];
      mockMessageRepo.find.mockResolvedValue(msgs);

      const res = await request(app.getHttpServer())
        .get(`/api/v1/messages/${chatId}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body).toHaveLength(2);
    });
  });
});
