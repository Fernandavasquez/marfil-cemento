import { PartialType } from '@nestjs/mapped-types';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateBancoDto } from './create-banco.dto.js';

export class UpdateBancoDto extends PartialType(CreateBancoDto) {
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
