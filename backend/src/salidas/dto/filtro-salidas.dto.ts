import { IsEnum, IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import { EstadoSalida } from '../entities/salida.entity.js';

export class FiltroSalidasDto {
  @IsOptional()
  @IsUUID('4')
  clienteId?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'desde debe ser AAAA-MM-DD' })
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hasta debe ser AAAA-MM-DD' })
  hasta?: string;

  /** si: solo las que ya están en una factura vigente; no: solo las que faltan facturar (sin las anuladas). */
  @IsOptional()
  @IsIn(['si', 'no'], { message: 'facturada debe ser si o no' })
  facturada?: 'si' | 'no';

  @IsOptional()
  @IsEnum(EstadoSalida, { message: 'estado debe ser vigente o anulada' })
  estado?: EstadoSalida;
}
