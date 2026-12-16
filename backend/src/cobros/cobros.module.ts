import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CobroPolicy } from './cobro.policy.js';
import { CobrosController } from './cobros.controller.js';
import { CobrosService } from './cobros.service.js';
import { Cobro } from './entities/cobro.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Cobro])],
  controllers: [CobrosController],
  providers: [CobrosService, CobroPolicy],
})
export class CobrosModule {}
