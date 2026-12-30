import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BancoPolicy } from './banco.policy.js';
import { BancosController } from './bancos.controller.js';
import { BancosService } from './bancos.service.js';
import { Banco } from './entities/banco.entity.js';
import { MovimientoBanco } from './entities/movimiento-banco.entity.js';
import { MovimientosBancoService } from './movimientos-banco.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Banco, MovimientoBanco])],
  controllers: [BancosController],
  providers: [BancosService, MovimientosBancoService, BancoPolicy],
  exports: [BancosService],
})
export class BancosModule {}
