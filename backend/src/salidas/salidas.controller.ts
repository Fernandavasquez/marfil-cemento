import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { AnularSalidaDto } from './dto/anular-salida.dto.js';
import { CreateSalidaDto } from './dto/create-salida.dto.js';
import { FiltroSalidasDto } from './dto/filtro-salidas.dto.js';
import { SalidaPolicy } from './salida.policy.js';
import { SalidasService } from './salidas.service.js';

@Controller('salidas')
export class SalidasController {
  constructor(private readonly salidasService: SalidasService) {}

  @Post()
  @Can(SalidaPolicy, 'registrar')
  create(@Body() dto: CreateSalidaDto, @CurrentUser() usuario: Usuario) {
    return this.salidasService.create(dto, usuario);
  }

  @Get()
  @Can(SalidaPolicy, 'ver')
  findAll(@Query() filtro: FiltroSalidasDto) {
    return this.salidasService.findAll(filtro);
  }

  @Get(':id')
  @Can(SalidaPolicy, 'ver')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.salidasService.findOne(id);
  }

  @Post(':id/anular')
  @Can(SalidaPolicy, 'anular')
  anular(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularSalidaDto,
    @CurrentUser() usuario: Usuario,
  ) {
    return this.salidasService.anular(id, dto.motivo, usuario);
  }
}
