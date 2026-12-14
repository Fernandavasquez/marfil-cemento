import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class FacturarNotaDto {
  /** Número de la factura de Cementos Progreso, p. ej. serie y número FEL. */
  @IsString()
  @IsNotEmpty({ message: 'Ingresa el número de factura' })
  @MaxLength(60)
  numeroFactura: string;

  /** Fecha de la factura, AAAA-MM-DD. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha de la factura debe ser AAAA-MM-DD' })
  fechaFactura: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  observaciones?: string;
}
