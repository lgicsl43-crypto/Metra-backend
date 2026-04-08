import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface TrustInput {
  currentScore: number;
  messageCount: number;       // total messages in the chat so far
  chatAgeMinutes: number;     // minutes since chat was created
}

/**
 * Deterministic trust score calculator.
 *
 * Formula (MVP):
 *   score = clamp(messagePoints + timePoints, 0, MAX)
 *
 *   messagePoints = messageCount * MESSAGE_WEIGHT   (1 point per message, up to 50)
 *   timePoints    = floor(chatAgeMinutes / 10)      (1 point per 10 min, up to 50)
 *
 * Score is always non-decreasing — it only ever increases.
 */
@Injectable()
export class TrustService {
  private readonly MAX: number;
  private readonly MESSAGE_WEIGHT = 1;
  private readonly TIME_INTERVAL_MINUTES = 10;

  constructor(private readonly config: ConfigService) {
    this.MAX = config.get<number>('app.trustScoreMax') ?? 100;
  }

  calculate(input: TrustInput): number {
    const messagePoints = Math.min(input.messageCount * this.MESSAGE_WEIGHT, this.MAX / 2);
    const timePoints = Math.min(
      Math.floor(input.chatAgeMinutes / this.TIME_INTERVAL_MINUTES),
      this.MAX / 2,
    );

    const computed = Math.min(messagePoints + timePoints, this.MAX);
    // Trust score never decreases
    return Math.max(computed, input.currentScore);
  }
}
