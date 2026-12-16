import { BadRequestException, Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { CierrePolicy } from './cierre.policy.js';
import { CierresService } from './cierres.service.js';
import { CerrarMesDto } from './dto/cerrar-mes.dto.js';

@Controller('cierres')
export class CierresController {
  constructor(private readonly cierres: CierresService) {}

  @Get()
  @Can(CierrePolicy, 'gestionar')
  estado() {
    return this.cierres.estado();
  }

  @Post()
  @Can(CierrePolicy, 'gestionar')
  cerrar(@Body() dto: CerrarMesDto, @CurrentUser() usuario: Usuario) {
    return this.cierres.cerrar(dto.mes, dto.nota, usuario);
  }

  @Delete(':mes')
  @Can(CierrePolicy, 'gestionar')
  reabrir(@Param('mes') mes: string) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new BadRequestException('mes debe ser AAAA-MM');
    return this.cierres.reabrir(mes);
  }
}
