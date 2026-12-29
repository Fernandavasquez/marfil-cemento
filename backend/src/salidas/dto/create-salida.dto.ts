import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import { FormaPagoSalida } from '../entities/salida.entity.js';

export const MAX_LINEAS_SALIDA = 30;

export class LineaSalidaDto {
  @IsUUID('4', { message: 'Selecciona la materia prima' })
  productoId: string;

  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad debe ser mayor que cero' })
  @Max(10_000_000)
  cantidad: number;

  /** Precio de venta c/u. Si no se envía, se usa el precio de venta de la materia prima. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'El precio puede tener como máximo 4 decimales' })
  @Min(0, { message: 'El precio no puede ser negativo' })
  @Max(10_000_000)
  precioUnitario?: number;
}

/** Lo que el cliente paga al llevarse el material: todo o una parte. */
export class PagoSalidaDto {
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'El monto pagado admite hasta 2 decimales' })
  @Min(0.01, { message: 'El monto pagado debe ser mayor que cero' })
  monto: number;

  /** Obligatorio en depósito y transferencia. */
  @IsOptional()
  @IsUUID('4', { message: 'Elige el banco' })
  bancoId?: string;

  /** Número de boleta, de cheque o de transferencia. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  referencia?: string;
}

export class CreateSalidaDto {
  /** Día del despacho, AAAA-MM-DD; no puede ser futuro. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe ser AAAA-MM-DD' })
  fecha: string;

  @IsUUID('4', { message: 'Selecciona el cliente' })
  clienteId: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Agrega al menos una materia prima' })
  @ArrayMaxSize(MAX_LINEAS_SALIDA, { message: `Máximo ${MAX_LINEAS_SALIDA} materias primas por salida` })
  @ValidateNested({ each: true })
  @Type(() => LineaSalidaDto)
  lineas: LineaSalidaDto[];

  /** ¿El cliente quiere factura? Si no se envía, sí. */
  @IsOptional()
  @IsBoolean({ message: 'Indica si el cliente quiere factura' })
  conFactura?: boolean;

  /** Cómo paga el cliente; crédito: se lo lleva sin pagar nada. */
  @IsOptional()
  @IsEnum(FormaPagoSalida, { message: 'La forma de pago debe ser efectivo, cheque, deposito, transferencia o credito' })
  formaPago?: FormaPagoSalida;

  /** Lo que paga ahora. Si no se envía, no se registra ningún pago. */
  @IsOptional()
  @ValidateNested()
  @Type(() => PagoSalidaDto)
  pago?: PagoSalidaDto;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  observaciones?: string;
}
