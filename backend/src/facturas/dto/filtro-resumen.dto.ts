import { IsOptional, IsUUID, Matches } from 'class-validator';

/** Rango opcional: sin fechas cuenta todo lo registrado. */
export class FiltroResumenDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'desde debe ser AAAA-MM-DD' })
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hasta debe ser AAAA-MM-DD' })
  hasta?: string;

  @IsOptional()
  @IsUUID('4')
  clienteId?: string;
}
