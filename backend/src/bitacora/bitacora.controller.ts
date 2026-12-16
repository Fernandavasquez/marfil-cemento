import { Controller, Get, Query } from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { BitacoraPolicy } from './bitacora.policy.js';
import { BitacoraService } from './bitacora.service.js';
import { FiltroBitacoraDto } from './dto/filtro-bitacora.dto.js';

@Controller('bitacora')
export class BitacoraController {
  constructor(private readonly bitacora: BitacoraService) {}

  @Get()
  @Can(BitacoraPolicy, 'ver')
  findAll(@Query() filtro: FiltroBitacoraDto) {
    return this.bitacora.findAll(filtro);
  }
}
