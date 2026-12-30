import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Producto } from '../productos/entities/producto.entity.js';
import { ControlMensualController } from './control-mensual.controller.js';
import { ControlMensualPolicy } from './control-mensual.policy.js';
import { ControlMensualService } from './control-mensual.service.js';
import { PendienteInicial } from './entities/pendiente-inicial.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Producto, PendienteInicial])],
  controllers: [ControlMensualController],
  providers: [ControlMensualService, ControlMensualPolicy],
  exports: [ControlMensualService],
})
export class ControlMensualModule {}
