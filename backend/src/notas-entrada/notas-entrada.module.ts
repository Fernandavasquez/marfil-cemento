import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProductosModule } from '../productos/productos.module.js';
import { NotaEntrada } from './entities/nota-entrada.entity.js';
import { NotaEntradaPolicy } from './nota-entrada.policy.js';
import { NotasEntradaController } from './notas-entrada.controller.js';
import { NotasEntradaService } from './notas-entrada.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([NotaEntrada]), ProductosModule],
  controllers: [NotasEntradaController],
  providers: [NotasEntradaService, NotaEntradaPolicy],
})
export class NotasEntradaModule {}
