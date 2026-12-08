import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { UnidadMedida } from '../entities/producto.entity.js';

/**
 * El código se genera solo (MP-0001, MP-0002…) y el stock empieza en 0:
 * más adelante lo moverán las entradas y salidas de bodega.
 */
export class CreateProductoDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa el nombre' })
  @MaxLength(150)
  nombre: string;

  @IsString()
  @IsNotEmpty({ message: 'Selecciona una categoría' })
  @MaxLength(80)
  categoria: string;

  @IsOptional()
  @IsEnum(UnidadMedida, { message: 'Unidad de medida inválida' })
  unidad?: UnidadMedida;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Precio costo inválido' })
  @Min(0, { message: 'El precio costo no puede ser negativo' })
  precioCompra: number;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Precio venta inválido' })
  @Min(0, { message: 'El precio venta no puede ser negativo' })
  precioVenta: number;

  @IsOptional()
  @IsInt({ message: 'El stock mínimo debe ser un número entero' })
  @Min(0)
  stockMinimo?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  descripcion?: string;
}
