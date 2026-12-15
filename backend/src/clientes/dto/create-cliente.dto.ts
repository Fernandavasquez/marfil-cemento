import { IsNotEmpty, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CreateClienteDto {
  @IsString()
  @IsNotEmpty({ message: 'Ingresa el nombre del cliente' })
  @MaxLength(120)
  nombre: string;

  /** NIT con o sin guion (1234567-K), CUI de 13 dígitos o C/F. El servicio revisa el dígito verificador. */
  @IsString()
  @IsNotEmpty({ message: 'Ingresa el NIT o C/F' })
  @MaxLength(20)
  nit: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[\d\s()+-]*$/, { message: 'El teléfono solo puede tener números, espacios, +, - y paréntesis' })
  telefono?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  direccion?: string;
}
