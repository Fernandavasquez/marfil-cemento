import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ClientesModule } from '../clientes/clientes.module.js';
import { FacturasModule } from '../facturas/facturas.module.js';
import { CobroPolicy } from './cobro.policy.js';
import { CobrosController } from './cobros.controller.js';
import { CobrosService } from './cobros.service.js';
import { Cobro } from './entities/cobro.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Cobro]), FacturasModule, ClientesModule],
  controllers: [CobrosController],
  providers: [CobrosService, CobroPolicy],
  exports: [CobrosService],
})
export class CobrosModule {}
