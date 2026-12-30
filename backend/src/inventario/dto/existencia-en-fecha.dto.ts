import { IsUUID, Matches } from 'class-validator';

export class ExistenciaEnFechaDto {
  @IsUUID('4')
  productoId: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'fecha debe ser AAAA-MM-DD' })
  fecha: string;
}
