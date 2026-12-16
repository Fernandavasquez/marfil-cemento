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
import { CreateProductoDto } from './dto/create-producto.dto.js';
import { UpdateProductoDto } from './dto/update-producto.dto.js';
import { GuardarMinimosDto } from './dto/guardar-minimos.dto.js';
import { ProductoPolicy } from './producto.policy.js';
import { ProductosService } from './productos.service.js';

// Materia prima. Todos con sesión la consultan; admin y secretaria la gestionan.
@Controller('productos')
export class ProductosController {
  constructor(private readonly productosService: ProductosService) {}

  @Post()
  @Can(ProductoPolicy, 'gestionar')
  create(@Body() dto: CreateProductoDto) {
    return this.productosService.create(dto);
  }

  @Get()
  @Can.Anyone()
  findAll() {
    return this.productosService.findAll();
  }

  @Get(':id')
  @Can.Anyone()
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.productosService.findOne(id);
  }

  /** Guarda varios stocks mínimos a la vez (va antes de ':id'). */
  @Patch('minimos')
  @Can(ProductoPolicy, 'gestionar')
  guardarMinimos(@Body() dto: GuardarMinimosDto) {
    return this.productosService.guardarMinimos(dto.minimos);
  }

  @Patch(':id')
  @Can(ProductoPolicy, 'gestionar')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductoDto,
  ) {
    return this.productosService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Can(ProductoPolicy, 'eliminar')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.productosService.remove(id);
  }
}
