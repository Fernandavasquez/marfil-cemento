import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientesModule } from '../clientes/clientes.module.js';
import { ProductosModule } from '../productos/productos.module.js';
import { FacturaLinea } from './entities/factura-linea.entity.js';
import { FacturaSalidaLinea } from './entities/factura-salida-linea.entity.js';
import { FacturaSalida } from './entities/factura-salida.entity.js';
import { Factura } from './entities/factura.entity.js';
import { FacturaPolicy } from './factura.policy.js';
import { FacturasController } from './facturas.controller.js';
import { FacturasService } from './facturas.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Factura, FacturaLinea, FacturaSalida, FacturaSalidaLinea]), ClientesModule, ProductosModule],
  controllers: [FacturasController],
  providers: [FacturasService, FacturaPolicy],
  exports: [FacturasService],
})
export class FacturasModule {}
