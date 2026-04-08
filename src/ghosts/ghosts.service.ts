import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GhostProfile, VisibilityStatus } from './entities/ghost-profile.entity';
import { UpdateLocationDto } from './dto/update-location.dto';
import { NearbyQueryDto } from './dto/nearby-query.dto';

/** Haversine distance in kilometres between two lat/lng points */
function haversineKm(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

@Injectable()
export class GhostsService {
  constructor(
    @InjectRepository(GhostProfile)
    private readonly ghostRepo: Repository<GhostProfile>,
  ) {}

  /**
   * Returns visible ghost profiles within radiusKm of the given coordinates.
   * Excludes the requesting user's own profile.
   */
  async findNearby(query: NearbyQueryDto, requestingUserId: string): Promise<GhostProfile[]> {
    const { latitude, longitude, radiusKm = 5 } = query;

    // Bounding-box pre-filter in SQL, then precise Haversine in memory.
    // For MVP scale this is fine; for large datasets add PostGIS.
    const degreeBuffer = radiusKm / 111; // ~1 degree latitude = 111 km

    const candidates = await this.ghostRepo
      .createQueryBuilder('g')
      .where('g.visibility_status = :status', { status: VisibilityStatus.VISIBLE })
      .andWhere('g.latitude IS NOT NULL')
      .andWhere('g.longitude IS NOT NULL')
      .andWhere('g.user_id != :userId', { userId: requestingUserId })
      .andWhere('g.latitude  BETWEEN :minLat AND :maxLat', {
        minLat: latitude - degreeBuffer,
        maxLat: latitude + degreeBuffer,
      })
      .andWhere('g.longitude BETWEEN :minLon AND :maxLon', {
        minLon: longitude - degreeBuffer,
        maxLon: longitude + degreeBuffer,
      })
      .getMany();

    return candidates.filter(
      (g) => haversineKm(latitude, longitude, Number(g.latitude), Number(g.longitude)) <= radiusKm,
    );
  }

  async updateLocation(userId: string, dto: UpdateLocationDto): Promise<GhostProfile> {
    let ghost = await this.ghostRepo.findOne({ where: { userId } });

    if (!ghost) {
      ghost = this.ghostRepo.create({ userId });
    }

    ghost.latitude = dto.latitude;
    ghost.longitude = dto.longitude;
    ghost.lastSeenAt = new Date();

    if (dto.visibilityStatus) {
      ghost.visibilityStatus = dto.visibilityStatus;
    }

    return this.ghostRepo.save(ghost);
  }

  async findByUserId(userId: string): Promise<GhostProfile | null> {
    return this.ghostRepo.findOne({ where: { userId } });
  }
}
