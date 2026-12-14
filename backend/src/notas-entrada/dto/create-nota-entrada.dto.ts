import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { FormaPago } from '../entities/nota-entrada.entity.js';

export const MAX_LINEAS = 30;

export class LineaNotaEntradaDto {
  @IsUUID('4', { message: 'Selecciona la materia prima' })
  productoId: string;

  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad debe ser mayor que cero' })
  cantidad: number;

  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'Precio unitario inválido' })
  @Min(0)
  precioUnitario: number;
}

export class CreateNotaEntradaDto {
  @IsString()
  @Matches(/^\d{4,30}$/, { message: 'El número de pedido debe tener solo dígitos' })
  numeroPedido: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  proveedor?: string;

  @IsArray({ message: 'Agrega la materia prima del pedido' })
  @ArrayMinSize(1, { message: 'El pedido debe llevar al menos una materia prima' })
  @ArrayMaxSize(MAX_LINEAS, { message: `Un pedido lleva como máximo ${MAX_LINEAS} líneas` })
  @ValidateNested({ each: true })
  @Type(() => LineaNotaEntradaDto)
  lineas: LineaNotaEntradaDto[];

  /** Fecha del pedido, AAAA-MM-DD; no puede ser futura. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha del pedido debe ser AAAA-MM-DD' })
  fechaPedido: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa el lugar de entrega' })
  @MaxLength(150)
  lugarEntrega: string;

  @IsEnum(FormaPago, { message: 'La forma de pago debe ser abasto o nota_credito' })
  formaPago: FormaPago;

  /** Banco del que se paga: se le descuenta el total del pedido. */
  @IsUUID('4', { message: 'Selecciona el banco' })
  bancoId: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa la cuenta' })
  @MaxLength(80)
  cuenta: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa el número de autorización' })
  @MaxLength(60)
  autorizacion: string;
}
