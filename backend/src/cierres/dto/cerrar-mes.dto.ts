import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class CerrarMesDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'mes debe ser AAAA-MM' })
  mes: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  nota?: string;
}
