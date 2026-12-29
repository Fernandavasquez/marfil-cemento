import { IsEnum, IsOptional, IsUUID, Matches } from 'class-validator';
import { EstadoCobro } from '../entities/cobro.entity.js';

export class FiltroCobrosDto {
  @IsOptional()
  @IsUUID('4')
  clienteId?: string;

  @IsOptional()
  @IsUUID('4')
  facturaId?: string;

  @IsOptional()
  @IsUUID('4')
  salidaId?: string;

  @IsOptional()
  @IsEnum(EstadoCobro, { message: 'estado debe ser vigente o anulado' })
  estado?: EstadoCobro;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'desde debe ser AAAA-MM-DD' })
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hasta debe ser AAAA-MM-DD' })
  hasta?: string;
}

export class FiltroCuentasDto {
  /** Fecha de corte: saldos a ese día. Por omisión, hoy. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'corte debe ser AAAA-MM-DD' })
  corte?: string;

  @IsOptional()
  @IsUUID('4')
  clienteId?: string;
}

export class FiltroEstadoCuentaDto {
  @IsUUID('4', { message: 'Elige el cliente' })
  clienteId: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'desde debe ser AAAA-MM-DD' })
  desde: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hasta debe ser AAAA-MM-DD' })
  hasta: string;
}
