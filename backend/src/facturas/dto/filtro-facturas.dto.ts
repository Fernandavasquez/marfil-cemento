import { IsEnum, IsOptional, IsUUID, Matches } from 'class-validator';
import { EstadoFactura } from '../entities/factura.entity.js';

export class FiltroFacturasDto {
  @IsOptional()
  @IsUUID('4')
  clienteId?: string;

  @IsOptional()
  @IsEnum(EstadoFactura, { message: 'estado debe ser vigente o anulada' })
  estado?: EstadoFactura;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'desde debe ser AAAA-MM-DD' })
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hasta debe ser AAAA-MM-DD' })
  hasta?: string;
}
