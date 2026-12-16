import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BitacoraController } from './bitacora.controller.js';
import { BitacoraInterceptor } from './bitacora.interceptor.js';
import { BitacoraPolicy } from './bitacora.policy.js';
import { BitacoraService } from './bitacora.service.js';
import { RegistroBitacora } from './entities/registro-bitacora.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([RegistroBitacora])],
  controllers: [BitacoraController],
  providers: [BitacoraService, BitacoraPolicy, { provide: APP_INTERCEPTOR, useClass: BitacoraInterceptor }],
})
export class BitacoraModule {}
