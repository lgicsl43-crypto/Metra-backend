import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GhostProfile } from './entities/ghost-profile.entity';
import { GhostsService } from './ghosts.service';
import { GhostsController } from './ghosts.controller';

@Module({
  imports: [TypeOrmModule.forFeature([GhostProfile])],
  controllers: [GhostsController],
  providers: [GhostsService],
  exports: [GhostsService],
})
export class GhostsModule {}
