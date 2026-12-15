import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MovimientoInventario } from './entities/movimiento-inventario.entity.js';
import { InventarioController } from './inventario.controller.js';
import { InventarioPolicy } from './inventario.policy.js';
import { InventarioService } from './inventario.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([MovimientoInventario])],
  controllers: [InventarioController],
  providers: [InventarioService, InventarioPolicy],
  exports: [InventarioService],
})
export class InventarioModule {}
