import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateUnidadDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa el nombre de la unidad' })
  @MaxLength(40)
  nombre: string;

  /** Si no se escribe, se arma con el nombre: "Saco" → "Sacos", "Unidad" → "Unidades". */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  plural?: string;
}
