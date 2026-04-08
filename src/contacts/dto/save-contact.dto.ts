import { IsUUID, IsOptional, IsString, MaxLength } from 'class-validator';

export class SaveContactDto {
  @IsUUID()
  chatId: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  nickname?: string;
}
