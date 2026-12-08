import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'Ingresa un correo válido' })
  @MaxLength(160)
  email: string;

  @IsString()
  @IsNotEmpty({ message: 'Ingresa la contraseña' })
  @MaxLength(128)
  password: string;
}
