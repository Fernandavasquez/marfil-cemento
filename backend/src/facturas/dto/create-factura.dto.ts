import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export const MAX_LINEAS_FACTURA = 30;
export const MAX_SALIDAS_FACTURA = 50;

export class LineaFacturaDto {
  @IsUUID('4', { message: 'Selecciona la materia prima' })
  productoId: string;

  @IsInt({ message: 'La cantidad debe ser un número entero' })
  @Min(1, { message: 'La cantidad debe ser mayor que cero' })
  @Max(10_000_000)
  cantidad: number;

  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'El precio puede tener como máximo 4 decimales' })
  @IsPositive({ message: 'El precio debe ser mayor que cero' })
  @Max(10_000_000)
  precioUnitario: number;
}

export class CreateFacturaDto {
  @IsOptional()
  @IsString()
  @MaxLength(30)
  serie?: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa el número de factura' })
  @MaxLength(30)
  numero: string;

  /** Día de la factura, AAAA-MM-DD; no puede ser futuro. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe ser AAAA-MM-DD' })
  fecha: string;

  @IsUUID('4', { message: 'Selecciona el cliente' })
  clienteId: string;

  @IsArray()
  @ArrayMinSize(1, { message: 'Agrega al menos una materia prima' })
  @ArrayMaxSize(MAX_LINEAS_FACTURA, { message: `Máximo ${MAX_LINEAS_FACTURA} materias primas por factura` })
  @ValidateNested({ each: true })
  @Type(() => LineaFacturaDto)
  lineas: LineaFacturaDto[];

  @IsOptional()
  @IsString()
  @MaxLength(300)
  observaciones?: string;

  /** Otro nombre para la factura, si lo pidió quien compró. Va con su NIT y con las salidas de esa compra. */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  aNombreDe?: string;

  /** NIT con o sin guion, CUI de 13 dígitos o C/F. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  aNombreNit?: string;

  /** Salidas de bodega que cobra esta factura (del mismo cliente y con algo por facturar). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SALIDAS_FACTURA, { message: `Máximo ${MAX_SALIDAS_FACTURA} salidas por factura` })
  @IsUUID('4', { each: true, message: 'Salida no válida' })
  salidaIds?: string[];
}
