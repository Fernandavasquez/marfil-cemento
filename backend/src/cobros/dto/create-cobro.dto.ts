import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { FormaCobro } from '../entities/cobro.entity.js';

export class CreateCobroDto {
  /** La factura que paga, o… */
  @IsOptional()
  @IsUUID('4', { message: 'Elige la factura' })
  facturaId?: string;

  /** …la salida que el cliente pidió sin factura. Se envía una de las dos. */
  @IsOptional()
  @IsUUID('4', { message: 'Elige la salida' })
  salidaId?: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'fecha debe ser AAAA-MM-DD' })
  fecha: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto admite hasta 2 decimales' })
  @Min(0.01, { message: 'El monto debe ser mayor que cero' })
  monto: number;

  @IsEnum(FormaCobro, { message: 'forma debe ser efectivo, deposito, transferencia o cheque' })
  forma: FormaCobro;

  @IsOptional()
  @IsUUID('4')
  bancoId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  referencia?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  observaciones?: string;
}
