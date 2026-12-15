import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class AnularFacturaDto {
  @IsString()
  @IsNotEmpty({ message: 'Escribe el motivo de la anulación' })
  @MaxLength(200)
  motivo: string;
}
