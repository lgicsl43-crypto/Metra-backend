import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { MessagesService } from '../../../src/messages/messages.service';
import { Message, MessageStatus } from '../../../src/messages/entities/message.entity';
import { ChatsService } from '../../../src/chats/chats.service';
import { TrustService } from '../../../src/trust/trust.service';
import { Chat, ChatStatus } from '../../../src/chats/entities/chat.entity';

const mockMessageRepo = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
};

const activeChat: Partial<Chat> = {
  id: 'chat-abc',
  user1Id: 'user-1',
  user2Id: 'user-2',
  status: ChatStatus.ACTIVE,
  trustScore: 5,
  createdAt: new Date(Date.now() - 30 * 60000), // 30 min ago
};

const expiredChat: Partial<Chat> = {
  ...activeChat,
  id: 'chat-expired',
  status: ChatStatus.EXPIRED,
};

const mockChatsService = {
  findById: jest.fn(),
  assertParticipant: jest.fn(),
  touchLastMessage: jest.fn(),
  countMessages: jest.fn(),
  updateTrustScore: jest.fn(),
};

const mockTrustService = {
  calculate: jest.fn(),
};

describe('MessagesService', () => {
  let service: MessagesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MessagesService,
        { provide: getRepositoryToken(Message), useValue: mockMessageRepo },
        { provide: ChatsService, useValue: mockChatsService },
        { provide: TrustService, useValue: mockTrustService },
      ],
    }).compile();

    service = module.get<MessagesService>(MessagesService);
    jest.clearAllMocks();
  });

  describe('send', () => {
    const senderId = 'user-1';
    const dto = { chatId: 'chat-abc', content: 'Hello ghost' };

    it('persists a message and updates trust + lastMessageAt', async () => {
      mockChatsService.findById.mockResolvedValue(activeChat);
      mockChatsService.assertParticipant.mockReturnValue(undefined);
      mockChatsService.countMessages.mockResolvedValue(6);
      mockTrustService.calculate.mockReturnValue(12);

      const savedMsg: Partial<Message> = {
        id: 'msg-1',
        chatId: dto.chatId,
        senderId,
        content: dto.content,
        status: MessageStatus.SENT,
        createdAt: new Date(),
      };
      mockMessageRepo.create.mockReturnValue(savedMsg);
      mockMessageRepo.save.mockResolvedValue(savedMsg);

      const result = await service.send(senderId, dto);

      expect(mockMessageRepo.save).toHaveBeenCalledTimes(1);
      expect(mockChatsService.touchLastMessage).toHaveBeenCalledWith(dto.chatId);
      expect(mockChatsService.updateTrustScore).toHaveBeenCalledWith(dto.chatId, 12);
      expect(result.content).toBe(dto.content);
    });

    it('throws BadRequestException when chat is expired', async () => {
      mockChatsService.findById.mockResolvedValue(expiredChat);
      mockChatsService.assertParticipant.mockReturnValue(undefined);

      await expect(service.send(senderId, { ...dto, chatId: 'chat-expired' })).rejects.toThrow(
        BadRequestException,
      );
      expect(mockMessageRepo.save).not.toHaveBeenCalled();
    });

    it('propagates ForbiddenException from assertParticipant', async () => {
      mockChatsService.findById.mockResolvedValue(activeChat);
      mockChatsService.assertParticipant.mockImplementation(() => {
        throw new ForbiddenException('Not a participant');
      });

      await expect(service.send('outsider', dto)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('findByChatId', () => {
    it('returns messages ordered by createdAt ASC', async () => {
      mockChatsService.findById.mockResolvedValue(activeChat);
      mockChatsService.assertParticipant.mockReturnValue(undefined);

      const messages = [{ id: 'm1' }, { id: 'm2' }];
      mockMessageRepo.find.mockResolvedValue(messages);

      const result = await service.findByChatId('chat-abc', 'user-1');

      expect(mockMessageRepo.find).toHaveBeenCalledWith({
        where: { chatId: 'chat-abc' },
        order: { createdAt: 'ASC' },
      });
      expect(result).toHaveLength(2);
    });
  });
});
