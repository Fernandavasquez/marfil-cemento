import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { BancoPolicy } from './banco.policy.js';
import { BancosService } from './bancos.service.js';
import { CreateBancoDto } from './dto/create-banco.dto.js';
import { AnularMovimientoBancoDto, CreateMovimientoBancoDto, FiltroMovimientosBancoDto } from './dto/movimiento-banco.dto.js';
import { UpdateBancoDto } from './dto/update-banco.dto.js';
import { MovimientosBancoService } from './movimientos-banco.service.js';

@Controller('bancos')
export class BancosController {
  constructor(
    private readonly bancosService: BancosService,
    private readonly movimientos: MovimientosBancoService,
  ) {}

  @Post()
  @Can(BancoPolicy, 'gestionar')
  create(@Body() dto: CreateBancoDto) {
    return this.bancosService.create(dto);
  }

  /** Los bancos con su saldo. */
  @Get()
  @Can(BancoPolicy, 'ver')
  findAll() {
    return this.movimientos.bancosConSaldo();
  }

  @Get(':id')
  @Can(BancoPolicy, 'ver')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.bancosService.findOne(id);
  }

  /** Historial de cambios del saldo. */
  @Get(':id/movimientos')
  @Can(BancoPolicy, 'ver')
  historial(@Param('id', ParseUUIDPipe) id: string, @Query() filtro: FiltroMovimientosBancoDto) {
    return this.movimientos.historial(id, filtro);
  }

  /** Anota el saldo de la cuenta, un depósito o un retiro. */
  @Post(':id/movimientos')
  @Can(BancoPolicy, 'gestionar')
  registrar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateMovimientoBancoDto, @CurrentUser() usuario: Usuario) {
    return this.movimientos.registrar(id, dto, usuario);
  }

  @Post(':id/movimientos/:movimientoId/anular')
  @Can(BancoPolicy, 'anularMovimiento')
  anular(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('movimientoId', ParseUUIDPipe) movimientoId: string,
    @Body() dto: AnularMovimientoBancoDto,
    @CurrentUser() usuario: Usuario,
  ) {
    return this.movimientos.anular(id, movimientoId, dto.motivo, usuario);
  }

  @Patch(':id')
  @Can(BancoPolicy, 'gestionar')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBancoDto) {
    return this.bancosService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Can(BancoPolicy, 'eliminar')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.bancosService.remove(id);
  }
}
