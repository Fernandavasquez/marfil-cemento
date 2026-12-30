import { IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class FacturarNotaDto {
  /** Número de la factura de Cementos Progreso, p. ej. serie y número FEL. */
  @IsString()
  @IsNotEmpty({ message: 'Ingresa el número de factura' })
  @MaxLength(60)
  numeroFactura: string;

  /** Número SAP de Cementos Progreso; opcional. */
  @IsOptional()
  @IsString()
  @MaxLength(40, { message: 'El número SAP es muy largo (máximo 40)' })
  numeroSap?: string;

  /** Fecha de la factura, AAAA-MM-DD. */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha de la factura debe ser AAAA-MM-DD' })
  fechaFactura: string;

  /** Solo abasto: días para pagar desde la fecha de la factura. Por omisión, 15. */
  @IsOptional()
  @IsInt({ message: 'Los días de gracia deben ser un número entero' })
  @Min(0, { message: 'Los días de gracia no pueden ser negativos' })
  @Max(365, { message: 'Los días de gracia no pueden pasar de 365' })
  diasGracia?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  observaciones?: string;
}
