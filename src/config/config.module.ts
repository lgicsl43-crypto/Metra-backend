import { Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { appConfig, supabaseConfig, databaseConfig, jwtConfig, throttleConfig } from './configuration';

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env.local', '.env'],
      load: [appConfig, supabaseConfig, databaseConfig, jwtConfig, throttleConfig],
      cache: true,
    }),
  ],
})
export class ConfigModule {}
