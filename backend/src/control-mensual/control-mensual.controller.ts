import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { ConsultaMesDto } from './dto/consulta-mes.dto.js';
import { GuardarPendientesDto } from './dto/guardar-pendientes.dto.js';
import { ControlMensualPolicy } from './control-mensual.policy.js';
import { ControlMensualService } from './control-mensual.service.js';

@Controller('control-mensual')
export class ControlMensualController {
  constructor(private readonly service: ControlMensualService) {}

  @Get()
  @Can(ControlMensualPolicy, 'ver')
  calcular(@Query() { mes }: ConsultaMesDto) {
    return this.service.calcular(mes);
  }

  @Get('pendientes-iniciales')
  @Can(ControlMensualPolicy, 'ver')
  listarPendientes() {
    return this.service.listarPendientes();
  }

  @Put('pendientes-iniciales')
  @Can(ControlMensualPolicy, 'configurar')
  guardarPendientes(@Body() dto: GuardarPendientesDto, @CurrentUser() usuario: Usuario) {
    return this.service.guardarPendientes(dto, usuario);
  }
}
