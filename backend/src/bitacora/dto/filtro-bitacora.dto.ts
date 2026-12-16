import { IsOptional, IsString, IsUUID, Matches, MaxLength } from 'class-validator';

export class FiltroBitacoraDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'desde debe ser AAAA-MM-DD' })
  desde?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'hasta debe ser AAAA-MM-DD' })
  hasta?: string;

  @IsOptional()
  @IsUUID('4')
  usuarioId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  modulo?: string;

  /** Busca en la acción, la referencia y el detalle. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  buscar?: string;
}
