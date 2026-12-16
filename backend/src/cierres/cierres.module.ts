import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CierrePolicy } from './cierre.policy.js';
import { CierresController } from './cierres.controller.js';
import { CierresService } from './cierres.service.js';
import { CierreMes } from './entities/cierre-mes.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([CierreMes])],
  controllers: [CierresController],
  providers: [CierresService, CierrePolicy],
})
export class CierresModule {}
