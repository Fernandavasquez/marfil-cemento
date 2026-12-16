import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { CobroPolicy } from './cobro.policy.js';
import { CobrosService } from './cobros.service.js';
import { AnularCobroDto } from './dto/anular-cobro.dto.js';
import { CreateCobroDto } from './dto/create-cobro.dto.js';
import { FiltroCobrosDto, FiltroCuentasDto, FiltroEstadoCuentaDto } from './dto/filtro-cobros.dto.js';

@Controller('cobros')
export class CobrosController {
  constructor(private readonly cobrosService: CobrosService) {}

  @Post()
  @Can(CobroPolicy, 'registrar')
  create(@Body() dto: CreateCobroDto, @CurrentUser() usuario: Usuario) {
    return this.cobrosService.create(dto, usuario);
  }

  @Get()
  @Can(CobroPolicy, 'ver')
  findAll(@Query() filtro: FiltroCobrosDto) {
    return this.cobrosService.findAll(filtro);
  }

  /** Saldos por cliente y antigüedad (va antes de ':id'). */
  @Get('cuentas-por-cobrar')
  @Can(CobroPolicy, 'ver')
  cuentasPorCobrar(@Query() filtro: FiltroCuentasDto) {
    return this.cobrosService.cuentasPorCobrar(filtro);
  }

  /** Estado de cuenta de un cliente en un periodo (va antes de ':id'). */
  @Get('estado-cuenta')
  @Can(CobroPolicy, 'ver')
  estadoCuenta(@Query() filtro: FiltroEstadoCuentaDto) {
    return this.cobrosService.estadoCuenta(filtro);
  }

  @Get(':id')
  @Can(CobroPolicy, 'ver')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cobrosService.findOne(id);
  }

  @Post(':id/anular')
  @Can(CobroPolicy, 'anular')
  anular(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AnularCobroDto, @CurrentUser() usuario: Usuario) {
    return this.cobrosService.anular(id, dto.motivo, usuario);
  }
}
