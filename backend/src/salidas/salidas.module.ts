import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientesModule } from '../clientes/clientes.module.js';
import { CobrosModule } from '../cobros/cobros.module.js';
import { InventarioModule } from '../inventario/inventario.module.js';
import { ProductosModule } from '../productos/productos.module.js';
import { SalidaLinea } from './entities/salida-linea.entity.js';
import { Salida } from './entities/salida.entity.js';
import { SalidaPolicy } from './salida.policy.js';
import { SalidasController } from './salidas.controller.js';
import { SalidasService } from './salidas.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Salida, SalidaLinea]), ClientesModule, ProductosModule, InventarioModule, CobrosModule],
  controllers: [SalidasController],
  providers: [SalidasService, SalidaPolicy],
})
export class SalidasModule {}
