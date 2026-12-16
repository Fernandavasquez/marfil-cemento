import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { AnularFacturaDto } from './dto/anular-factura.dto.js';
import { CreateFacturaDto } from './dto/create-factura.dto.js';
import { FiltroFacturasDto } from './dto/filtro-facturas.dto.js';
import { FiltroResumenDto } from './dto/filtro-resumen.dto.js';
import { FacturaPolicy } from './factura.policy.js';
import { FacturasService } from './facturas.service.js';

@Controller('facturas')
export class FacturasController {
  constructor(private readonly facturasService: FacturasService) {}

  @Post()
  @Can(FacturaPolicy, 'registrar')
  create(@Body() dto: CreateFacturaDto, @CurrentUser() usuario: Usuario) {
    return this.facturasService.create(dto, usuario);
  }

  @Get()
  @Can(FacturaPolicy, 'ver')
  findAll(@Query() filtro: FiltroFacturasDto) {
    return this.facturasService.findAll(filtro);
  }

  /** Despachado contra facturado por cliente (va antes de ':id'). */
  @Get('resumen-clientes')
  @Can(FacturaPolicy, 'ver')
  resumenClientes(@Query() filtro: FiltroResumenDto) {
    return this.facturasService.resumenClientes(filtro);
  }

  /** Ventas por mes y lo más vendido, para las gráficas del inicio (va antes de ':id'). */
  @Get('estadisticas')
  @Can(FacturaPolicy, 'ver')
  estadisticas() {
    return this.facturasService.estadisticas();
  }

  @Get(':id')
  @Can(FacturaPolicy, 'ver')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.facturasService.findOne(id);
  }

  @Post(':id/anular')
  @Can(FacturaPolicy, 'anular')
  anular(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularFacturaDto,
    @CurrentUser() usuario: Usuario,
  ) {
    return this.facturasService.anular(id, dto.motivo, usuario);
  }
}
