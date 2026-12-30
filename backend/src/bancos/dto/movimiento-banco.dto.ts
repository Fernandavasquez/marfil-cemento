import { Type } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { TipoMovimientoBanco } from '../entities/movimiento-banco.entity.js';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

export class CreateMovimientoBancoDto {
  @IsEnum(TipoMovimientoBanco, { message: 'tipo debe ser saldo, deposito o retiro' })
  tipo: TipoMovimientoBanco;

  @Matches(FECHA, { message: 'fecha debe ser AAAA-MM-DD' })
  fecha: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto admite hasta 2 decimales' })
  @Min(-999_999_999_999, { message: 'El monto es demasiado pequeño' })
  @Max(999_999_999_999, { message: 'El monto es demasiado grande' })
  monto: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  concepto?: string;

  /** Número de la boleta, cheque o transferencia. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  documento?: string;
}

export class AnularMovimientoBancoDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribe el motivo de la anulación' })
  @MaxLength(200)
  motivo: string;
}

export class FiltroMovimientosBancoDto {
  @IsOptional()
  @Matches(FECHA, { message: 'desde debe ser AAAA-MM-DD' })
  desde?: string;

  @IsOptional()
  @Matches(FECHA, { message: 'hasta debe ser AAAA-MM-DD' })
  hasta?: string;
}
