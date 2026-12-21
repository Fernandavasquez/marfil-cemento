import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateUnidadDto } from './create-unidad.dto.js';

export class UpdateUnidadDto extends PartialType(CreateUnidadDto) {
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
