import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BancosModule } from '../bancos/bancos.module.js';
import { InventarioModule } from '../inventario/inventario.module.js';
import { ProductosModule } from '../productos/productos.module.js';
import { NotaEntradaLinea } from './entities/nota-entrada-linea.entity.js';
import { NotaEntrada } from './entities/nota-entrada.entity.js';
import { NotaEntradaPolicy } from './nota-entrada.policy.js';
import { NotasEntradaController } from './notas-entrada.controller.js';
import { NotasEntradaService } from './notas-entrada.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([NotaEntrada, NotaEntradaLinea]), ProductosModule, BancosModule, InventarioModule],
  controllers: [NotasEntradaController],
  providers: [NotasEntradaService, NotaEntradaPolicy],
})
export class NotasEntradaModule {}
