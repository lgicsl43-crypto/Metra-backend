import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { ChatsService } from '../../../src/chats/chats.service';
import { Chat, ChatStatus } from '../../../src/chats/entities/chat.entity';
import { User } from '../../../src/users/entities/user.entity';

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
    if (key === 'app.chatExpiryHours') return 24;
    return undefined;
  }),
};

describe('ChatsService', () => {
  let service: ChatsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatsService,
        { provide: getRepositoryToken(Chat), useValue: mockChatRepo },
        { provide: getRepositoryToken(User), useValue: mockUserRepo },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<ChatsService>(ChatsService);
    jest.clearAllMocks();
  });

  describe('createOrRetrieve', () => {
    const userId = 'aaaa-0000';
    const recipientId = 'bbbb-1111';

    it('throws BadRequestException when user chats with themselves', async () => {
      await expect(
        service.createOrRetrieve(userId, { recipientId: userId }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when recipient does not exist', async () => {
      mockUserRepo.findOne.mockResolvedValue(null);
      await expect(
        service.createOrRetrieve(userId, { recipientId }),
      ).rejects.toThrow(NotFoundException);
    });

    it('returns existing chat without creating a duplicate', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: recipientId });
      const existing: Partial<Chat> = { id: 'chat-1', user1Id: userId, user2Id: recipientId };
      mockChatRepo.findOne.mockResolvedValue(existing);

      const result = await service.createOrRetrieve(userId, { recipientId });

      expect(result).toBe(existing);
      expect(mockChatRepo.save).not.toHaveBeenCalled();
    });

    it('creates a new chat with ordered user IDs', async () => {
      mockUserRepo.findOne.mockResolvedValue({ id: recipientId });
      mockChatRepo.findOne.mockResolvedValue(null);

      const newChat: Partial<Chat> = {
        id: 'new-chat',
        // aaaa < bbbb so user1Id = userId, user2Id = recipientId
        user1Id: userId,
        user2Id: recipientId,
        status: ChatStatus.ACTIVE,
        trustScore: 0,
      };
      mockChatRepo.create.mockReturnValue(newChat);
      mockChatRepo.save.mockResolvedValue(newChat);

      const result = await service.createOrRetrieve(userId, { recipientId });

      expect(mockChatRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ user1Id: userId, user2Id: recipientId }),
      );
      expect(mockChatRepo.save).toHaveBeenCalledTimes(1);
      expect(result.user1Id).toBe(userId);
    });

    it('stores the smaller UUID as user1Id regardless of requester', async () => {
      // recipientId 'aaaa' < userId 'zzzz', so user1Id should be recipientId
      const bigUserId = 'zzzz-9999';
      const smallRecipient = 'aaaa-0001';

      mockUserRepo.findOne.mockResolvedValue({ id: smallRecipient });
      mockChatRepo.findOne.mockResolvedValue(null);

      const newChat: Partial<Chat> = {
        id: 'ordered-chat',
        user1Id: smallRecipient,
        user2Id: bigUserId,
      };
      mockChatRepo.create.mockReturnValue(newChat);
      mockChatRepo.save.mockResolvedValue(newChat);

      await service.createOrRetrieve(bigUserId, { recipientId: smallRecipient });

      expect(mockChatRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({ user1Id: smallRecipient, user2Id: bigUserId }),
      );
    });
  });

  describe('assertParticipant', () => {
    const chat: Partial<Chat> = { id: 'c1', user1Id: 'user-a', user2Id: 'user-b' };

    it('does not throw for user1', () => {
      expect(() => service.assertParticipant(chat as Chat, 'user-a')).not.toThrow();
    });

    it('does not throw for user2', () => {
      expect(() => service.assertParticipant(chat as Chat, 'user-b')).not.toThrow();
    });

    it('throws ForbiddenException for non-participant', () => {
      expect(() => service.assertParticipant(chat as Chat, 'user-c')).toThrow(ForbiddenException);
    });
  });

  describe('markExpired / markSaved', () => {
    it('calls update with EXPIRED status', async () => {
      mockChatRepo.update.mockResolvedValue({});
      await service.markExpired('chat-1');
      expect(mockChatRepo.update).toHaveBeenCalledWith('chat-1', { status: ChatStatus.EXPIRED });
    });

    it('calls update with SAVED status', async () => {
      mockChatRepo.update.mockResolvedValue({});
      await service.markSaved('chat-1');
      expect(mockChatRepo.update).toHaveBeenCalledWith('chat-1', { status: ChatStatus.SAVED });
    });
  });
});
