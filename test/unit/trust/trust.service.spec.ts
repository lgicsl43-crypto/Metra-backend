import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { TrustService } from '../../../src/trust/trust.service';

const mockConfigService = {
  get: jest.fn((key: string) => {
    if (key === 'app.trustScoreMax') return 100;
    return undefined;
  }),
};

describe('TrustService', () => {
  let service: TrustService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TrustService,
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<TrustService>(TrustService);
  });

  describe('calculate', () => {
    it('returns 0 for a brand-new chat with no messages', () => {
      const score = service.calculate({ currentScore: 0, messageCount: 0, chatAgeMinutes: 0 });
      expect(score).toBe(0);
    });

    it('awards 1 point per message up to 50', () => {
      const score = service.calculate({ currentScore: 0, messageCount: 30, chatAgeMinutes: 0 });
      expect(score).toBe(30);
    });

    it('caps message points at 50', () => {
      const score = service.calculate({ currentScore: 0, messageCount: 200, chatAgeMinutes: 0 });
      expect(score).toBe(50);
    });

    it('awards 1 point per 10 minutes up to 50', () => {
      const score = service.calculate({ currentScore: 0, messageCount: 0, chatAgeMinutes: 60 });
      expect(score).toBe(6);
    });

    it('caps time points at 50', () => {
      const score = service.calculate({ currentScore: 0, messageCount: 0, chatAgeMinutes: 9999 });
      expect(score).toBe(50);
    });

    it('combines message and time points up to max 100', () => {
      const score = service.calculate({
        currentScore: 0, messageCount: 50, chatAgeMinutes: 500,
      });
      expect(score).toBe(100);
    });

    it('never decreases below currentScore', () => {
      const score = service.calculate({ currentScore: 80, messageCount: 1, chatAgeMinutes: 0 });
      expect(score).toBe(80);
    });

    it('does not exceed MAX', () => {
      const score = service.calculate({ currentScore: 99, messageCount: 9999, chatAgeMinutes: 9999 });
      expect(score).toBe(100);
    });
  });
});
