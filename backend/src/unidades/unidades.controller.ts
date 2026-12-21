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
} from '@nestjs/common';
import { Can } from '@nestjs/authorization';
import { UnidadPolicy } from './unidad.policy.js';
import { UnidadesService } from './unidades.service.js';
import { CreateUnidadDto } from './dto/create-unidad.dto.js';
import { UpdateUnidadDto } from './dto/update-unidad.dto.js';

@Controller('unidades')
export class UnidadesController {
  constructor(private readonly unidadesService: UnidadesService) {}

  @Post()
  @Can(UnidadPolicy, 'gestionar')
  create(@Body() dto: CreateUnidadDto) {
    return this.unidadesService.create(dto);
  }

  @Get()
  @Can.Anyone()
  findAll() {
    return this.unidadesService.findAll();
  }

  @Get(':id')
  @Can.Anyone()
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.unidadesService.findOne(id);
  }

  @Patch(':id')
  @Can(UnidadPolicy, 'gestionar')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUnidadDto) {
    return this.unidadesService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Can(UnidadPolicy, 'eliminar')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.unidadesService.remove(id);
  }
}
