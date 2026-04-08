import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  MessageBody,
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WsException,
} from '@nestjs/websockets';
import { UseGuards, Logger, UsePipes, ValidationPipe } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MessagesService } from './messages.service';
import { ChatsService } from '../chats/chats.service';
import { SendMessageDto } from './dto/send-message.dto';
import { TypingIndicatorDto } from './dto/typing-indicator.dto';
import { User } from '../users/entities/user.entity';

@WebSocketGateway({
  cors: { origin: '*', credentials: false },
  namespace: '/',
})
export class MessagesGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(MessagesGateway.name);

  constructor(
    private readonly messagesService: MessagesService,
    private readonly chatsService: ChatsService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  // ── Connection lifecycle ──────────────────────────────────────────────────

  async handleConnection(client: Socket) {
    try {
      const user = await this.authenticateClient(client);
      client.data.user = user;
      this.logger.log(`WS connected: ${user.username} (${client.id})`);
    } catch {
      this.logger.warn(`WS rejected unauthenticated connection: ${client.id}`);
      client.emit('error', { message: 'Authentication required' });
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const username = client.data.user?.username ?? 'unknown';
    this.logger.log(`WS disconnected: ${username} (${client.id})`);
  }

  // ── Events ────────────────────────────────────────────────────────────────

  /**
   * Client joins a chat room to receive messages for that chat.
   * Event: join_chat
   * Payload: { chatId: string }
   */
  @SubscribeMessage('join_chat')
  async handleJoinChat(
    @MessageBody() data: { chatId: string },
    @ConnectedSocket() client: Socket,
  ) {
    const user: User = client.data.user;
    const chat = await this.chatsService.findById(data.chatId);
    this.chatsService.assertParticipant(chat, user.id);

    await client.join(data.chatId);
    this.logger.log(`${user.username} joined room ${data.chatId}`);
    return { event: 'joined_chat', chatId: data.chatId };
  }

  /**
   * Client leaves a chat room.
   * Event: leave_chat
   * Payload: { chatId: string }
   */
  @SubscribeMessage('leave_chat')
  async handleLeaveChat(
    @MessageBody() data: { chatId: string },
    @ConnectedSocket() client: Socket,
  ) {
    await client.leave(data.chatId);
    return { event: 'left_chat', chatId: data.chatId };
  }

  /**
   * Send a message. Persists to DB and broadcasts to the chat room.
   * Event: send_message
   * Payload: SendMessageDto
   */
  @UsePipes(new ValidationPipe({ whitelist: true }))
  @SubscribeMessage('send_message')
  async handleSendMessage(
    @MessageBody() dto: SendMessageDto,
    @ConnectedSocket() client: Socket,
  ) {
    const user: User = client.data.user;

    let message: any;
    try {
      message = await this.messagesService.send(user.id, dto);
    } catch (err) {
      throw new WsException(err.message ?? 'Failed to send message');
    }

    const payload = {
      id: message.id,
      chatId: message.chatId,
      senderId: message.senderId,
      content: message.content,
      status: message.status,
      createdAt: message.createdAt,
    };

    // Broadcast to everyone in the room including sender
    this.server.to(dto.chatId).emit('receive_message', payload);

    return { event: 'message_sent', message: payload };
  }

  /**
   * Broadcast typing indicator to the other participant.
   * Event: typing_indicator
   * Payload: TypingIndicatorDto
   */
  @UsePipes(new ValidationPipe({ whitelist: true }))
  @SubscribeMessage('typing_indicator')
  async handleTyping(
    @MessageBody() dto: TypingIndicatorDto,
    @ConnectedSocket() client: Socket,
  ) {
    const user: User = client.data.user;

    // Broadcast to others in room (not back to sender)
    client.to(dto.chatId).emit('typing_indicator', {
      chatId: dto.chatId,
      userId: user.id,
      username: user.username,
      isTyping: dto.isTyping,
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private async authenticateClient(client: Socket): Promise<User> {
    const token =
      client.handshake.auth?.token ||
      client.handshake.headers?.authorization?.replace('Bearer ', '');

    if (!token) throw new WsException('Missing token');

    let payload: any;
    try {
      payload = this.jwtService.verify(token, {
        secret: this.config.get<string>('jwt.secret'),
      });
    } catch {
      throw new WsException('Invalid token');
    }

    const user = await this.userRepo.findOne({ where: { id: payload.sub } });
    if (!user) throw new WsException('User not found');
    return user;
  }

  /** Called by the expiry worker to notify users their chat expired */
  notifyChatExpired(chatId: string) {
    this.server.to(chatId).emit('chat_expired', { chatId });
  }
}
