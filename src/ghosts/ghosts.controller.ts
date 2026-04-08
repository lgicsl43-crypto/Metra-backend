import { Controller, Get, Post, Body, Query, UseGuards } from '@nestjs/common';
import { GhostsService } from './ghosts.service';
import { UpdateLocationDto } from './dto/update-location.dto';
import { NearbyQueryDto } from './dto/nearby-query.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';

@UseGuards(JwtAuthGuard)
@Controller('ghosts')
export class GhostsController {
  constructor(private readonly ghostsService: GhostsService) {}

  /** GET /ghosts/nearby?latitude=&longitude=&radiusKm= */
  @Get('nearby')
  async nearby(@Query() query: NearbyQueryDto, @CurrentUser() user: User) {
    const ghosts = await this.ghostsService.findNearby(query, user.id);
    return ghosts.map((g) => ({
      id: g.id,
      displayName: g.displayName,
      avatarUrl: g.avatarUrl,
      latitude: g.latitude,
      longitude: g.longitude,
      lastSeenAt: g.lastSeenAt,
    }));
  }

  /** POST /ghosts/update-location */
  @Post('update-location')
  async updateLocation(@Body() dto: UpdateLocationDto, @CurrentUser() user: User) {
    const ghost = await this.ghostsService.updateLocation(user.id, dto);
    return {
      id: ghost.id,
      latitude: ghost.latitude,
      longitude: ghost.longitude,
      visibilityStatus: ghost.visibilityStatus,
      lastSeenAt: ghost.lastSeenAt,
    };
  }
}
