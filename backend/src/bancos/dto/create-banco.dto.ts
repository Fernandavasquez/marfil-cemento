import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateBancoDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa el nombre del banco' })
  @MaxLength(40)
  nombre: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa el número de cuenta' })
  @MaxLength(40)
  cuenta: string;
}
