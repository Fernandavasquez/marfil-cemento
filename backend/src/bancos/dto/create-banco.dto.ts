import { IsNotEmpty, IsNumber, IsString, Max, MaxLength, Min } from 'class-validator';

export class CreateBancoDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa el nombre del banco' })
  @MaxLength(40)
  nombre: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'La cantidad debe tener como máximo 2 decimales' })
  @Min(0, { message: 'La cantidad no puede ser negativa' })
  @Max(999_999_999_999.99)
  cantidad: number;
}
