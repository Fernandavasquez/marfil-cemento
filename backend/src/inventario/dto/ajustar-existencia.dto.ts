import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';

export class AjustarExistenciaDto {
  @IsUUID('4', { message: 'Selecciona la materia prima' })
  productoId: string;

  /** Lo que hay contado en bodega. */
  @IsInt({ message: 'La existencia debe ser un número entero' })
  @Min(0, { message: 'La existencia no puede ser negativa' })
  @Max(100_000_000)
  existencia: number;

  /** Día del conteo, AAAA-MM-DD; si no se envía, hoy. */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'La fecha debe ser AAAA-MM-DD' })
  fecha?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivo?: string;
}
