import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

/** Pago de la factura de un pedido por abasto: aquí sale el dinero del banco. */
export class PagarAbastoDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha del pago debe ser AAAA-MM-DD' })
  fecha: string;

  @IsUUID('4', { message: 'Elige el banco del que salió el pago' })
  bancoId: string;

  /** Interés cobrado por pagar tarde, en quetzales; se suma a lo que sale del banco. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El interés admite hasta 2 decimales' })
  @Min(0, { message: 'El interés no puede ser negativo' })
  @Max(999_999_999, { message: 'El interés es demasiado grande' })
  interes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  referencia?: string;
}

export class AnularPagoAbastoDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribe el motivo' })
  @MaxLength(200)
  motivo: string;
}

export class DiasGraciaDto {
  @IsInt({ message: 'Los días de gracia deben ser un número entero' })
  @Min(0, { message: 'Los días de gracia no pueden ser negativos' })
  @Max(365, { message: 'Los días de gracia no pueden pasar de 365' })
  diasGracia: number;
}
