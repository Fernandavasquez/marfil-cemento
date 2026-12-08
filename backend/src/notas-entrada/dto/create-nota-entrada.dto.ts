import {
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
} from 'class-validator';
import { FormaPago } from '../entities/nota-entrada.entity.js';

export class CreateNotaEntradaDto {
  @IsString()
  @Matches(/^\d{4,30}$/, { message: 'El número de pedido debe tener solo dígitos' })
  numeroPedido: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  proveedor?: string;

  @IsUUID('4', { message: 'Selecciona un producto' })
  productoId: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa el lugar de entrega' })
  @MaxLength(150)
  lugarEntrega: string;

  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad debe ser mayor que cero' })
  cantidad: number;

  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'Precio unitario inválido' })
  @Min(0)
  precioUnitario: number;

  @IsEnum(FormaPago, { message: 'La forma de pago debe ser abasto o nota_credito' })
  formaPago: FormaPago;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa el banco' })
  @MaxLength(40)
  banco: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa la cuenta' })
  @MaxLength(80)
  cuenta: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa el número de autorización' })
  @MaxLength(60)
  autorizacion: string;
}
