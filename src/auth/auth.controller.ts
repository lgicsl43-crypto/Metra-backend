import { Controller, Post, HttpCode, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Public } from '../common/decorators/public.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /auth/anonymous
   * No body required. Creates an anonymous user and returns a JWT.
   */
  @Public()
  @Post('anonymous')
  @HttpCode(HttpStatus.CREATED)
  async anonymous() {
    const { token, user } = await this.authService.signInAnonymously();
    return {
      token,
      user: {
        id: user.id,
        username: user.username,
        avatarUrl: user.avatarUrl,
        isAnonymous: user.isAnonymous,
      },
    };
  }
}
