import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { AjustarExistenciaDto } from './dto/ajustar-existencia.dto.js';
import { ExistenciaEnFechaDto } from './dto/existencia-en-fecha.dto.js';
import { FiltroMovimientosDto } from './dto/filtro-movimientos.dto.js';
import { InventarioPolicy } from './inventario.policy.js';
import { InventarioService } from './inventario.service.js';

@Controller('inventario')
export class InventarioController {
  constructor(private readonly inventarioService: InventarioService) {}

  @Get('movimientos')
  @Can(InventarioPolicy, 'ver')
  movimientos(@Query() filtro: FiltroMovimientosDto) {
    return this.inventarioService.findAll(filtro);
  }

  @Get('existencia')
  @Can(InventarioPolicy, 'ajustar')
  existencia(@Query() dto: ExistenciaEnFechaDto) {
    return this.inventarioService.existenciaEnFecha(dto.productoId, dto.fecha);
  }

  @Post('ajustes')
  @Can(InventarioPolicy, 'ajustar')
  ajustar(@Body() dto: AjustarExistenciaDto, @CurrentUser() usuario: Usuario) {
    return this.inventarioService.ajustar(dto, usuario);
  }
}
