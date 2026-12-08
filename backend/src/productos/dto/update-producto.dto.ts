import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateProductoDto } from './create-producto.dto.js';

export class UpdateProductoDto extends PartialType(CreateProductoDto) {
  /** Desactivar en vez de eliminar, para conservar el historial. */
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
