import { PartialType } from '@nestjs/mapped-types';
import { CreateNotaEntradaDto } from './create-nota-entrada.dto.js';

export class UpdateNotaEntradaDto extends PartialType(CreateNotaEntradaDto) {}
