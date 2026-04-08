import { IsUUID, IsBoolean } from 'class-validator';

export class TypingIndicatorDto {
  @IsUUID()
  chatId: string;

  @IsBoolean()
  isTyping: boolean;
}
