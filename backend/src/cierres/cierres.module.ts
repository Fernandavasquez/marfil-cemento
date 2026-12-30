import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ControlMensualModule } from '../control-mensual/control-mensual.module.js';
import { CierrePolicy } from './cierre.policy.js';
import { CierresController } from './cierres.controller.js';
import { CierresService } from './cierres.service.js';
import { CierreMes } from './entities/cierre-mes.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([CierreMes]), ControlMensualModule],
  controllers: [CierresController],
  providers: [CierresService, CierrePolicy],
})
export class CierresModule {}
