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
import { CreateNotaEntradaDto } from './dto/create-nota-entrada.dto.js';
import { FacturarNotaDto } from './dto/facturar-nota.dto.js';
import { FiltroNotasDto } from './dto/filtro-notas.dto.js';
import { LiberarNotaDto } from './dto/liberar-nota.dto.js';
import { AnularPagoAbastoDto, DiasGraciaDto, PagarAbastoDto } from './dto/pago-abasto.dto.js';
import { UpdateNotaEntradaDto } from './dto/update-nota-entrada.dto.js';
import { NotaEntradaPolicy } from './nota-entrada.policy.js';
import { NotasEntradaService } from './notas-entrada.service.js';

@Controller('notas-entrada')
export class NotasEntradaController {
  constructor(private readonly notasService: NotasEntradaService) {}

  @Post()
  @Can(NotaEntradaPolicy, 'registrar')
  create(@Body() dto: CreateNotaEntradaDto, @CurrentUser() usuario: Usuario) {
    return this.notasService.create(dto, usuario);
  }

  @Get()
  @Can(NotaEntradaPolicy, 'ver')
  findAll(@Query() filtro: FiltroNotasDto) {
    return this.notasService.findAll(filtro);
  }

  @Get(':id')
  @Can(NotaEntradaPolicy, 'ver')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.notasService.findOne(id);
  }

  @Patch(':id')
  @Can(NotaEntradaPolicy, 'registrar')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateNotaEntradaDto) {
    return this.notasService.update(id, dto);
  }

  @Post(':id/liberar')
  @HttpCode(HttpStatus.OK)
  @Can(NotaEntradaPolicy, 'liberar')
  liberar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LiberarNotaDto,
    @CurrentUser() usuario: Usuario,
  ) {
    return this.notasService.liberar(id, dto, usuario);
  }

  @Post(':id/facturar')
  @HttpCode(HttpStatus.OK)
  @Can(NotaEntradaPolicy, 'facturar')
  facturar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FacturarNotaDto,
    @CurrentUser() usuario: Usuario,
  ) {
    return this.notasService.facturar(id, dto, usuario);
  }

  @Delete(':id/factura')
  @HttpCode(HttpStatus.OK)
  @Can(NotaEntradaPolicy, 'deshacerFactura')
  deshacerFactura(@Param('id', ParseUUIDPipe) id: string) {
    return this.notasService.deshacerFactura(id);
  }

  /** Paga la factura de un pedido por abasto: el dinero sale del banco. */
  @Post(':id/pago')
  @HttpCode(HttpStatus.OK)
  @Can(NotaEntradaPolicy, 'facturar')
  pagar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PagarAbastoDto, @CurrentUser() usuario: Usuario) {
    return this.notasService.pagar(id, dto, usuario);
  }

  /** Quita un pago registrado por error; el motivo queda en la bitácora. */
  @Post(':id/pago/anular')
  @HttpCode(HttpStatus.OK)
  @Can(NotaEntradaPolicy, 'deshacerFactura')
  anularPago(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AnularPagoAbastoDto) {
    return this.notasService.anularPago(id, dto.motivo);
  }

  @Patch(':id/dias-gracia')
  @Can(NotaEntradaPolicy, 'facturar')
  cambiarDiasGracia(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DiasGraciaDto) {
    return this.notasService.cambiarDiasGracia(id, dto.diasGracia);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Can(NotaEntradaPolicy, 'liberar')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.notasService.remove(id);
  }
}
