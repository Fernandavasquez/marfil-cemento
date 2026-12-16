import { IsEnum, IsOptional, IsUUID, Matches } from 'class-validator';
import { TipoMovimiento } from '../entities/movimiento-inventario.entity.js';

export class FiltroMovimientosDto {
  @IsOptional()
  @IsUUID('4')
  productoId?: string;

  /** Solo los movimientos de una salida de bodega (su kárdex). */
  @IsOptional()
  @IsUUID('4')
  salidaId?: string;

  /** Solo los movimientos de una nota de entrada (su kárdex). */
  @IsOptional()
  @IsUUID('4')
  notaId?: string;

  @IsOptional()
  @IsEnum(TipoMovimiento)
  tipo?: TipoMovimiento;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'desde debe ser AAAA-MM-DD' })
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hasta debe ser AAAA-MM-DD' })
  hasta?: string;
}
