import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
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

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Can(SalidaPolicy, 'anular')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.salidasService.remove(id);
  }
}
