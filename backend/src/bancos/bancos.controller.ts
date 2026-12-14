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
import { BancoPolicy } from './banco.policy.js';
import { BancosService } from './bancos.service.js';
import { CreateBancoDto } from './dto/create-banco.dto.js';
import { UpdateBancoDto } from './dto/update-banco.dto.js';

@Controller('bancos')
export class BancosController {
  constructor(private readonly bancosService: BancosService) {}

  @Post()
  @Can(BancoPolicy, 'gestionar')
  create(@Body() dto: CreateBancoDto) {
    return this.bancosService.create(dto);
  }

  @Get()
  @Can(BancoPolicy, 'ver')
  findAll() {
    return this.bancosService.findAll();
  }

  @Get(':id')
  @Can(BancoPolicy, 'ver')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.bancosService.findOne(id);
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
