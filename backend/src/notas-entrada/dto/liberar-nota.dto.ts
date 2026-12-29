import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/** Quita espacios de más, para que un campo con solo espacios cuente como vacío. */
const limpiar = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

/** Quién fue a recoger el pedido y a dónde lo lleva. */
export class LiberarNotaDto {
  @Transform(limpiar)
  @IsString({ message: 'Ingresa el nombre del piloto' })
  @IsNotEmpty({ message: 'Ingresa el nombre del piloto' })
  @MaxLength(120, { message: 'El nombre del piloto es muy largo (máximo 120)' })
  piloto: string;

  /** Se guarda en mayúsculas. */
  @Transform((p) => {
    const placa = limpiar(p);
    return typeof placa === 'string' ? placa.toUpperCase() : placa;
  })
  @IsString({ message: 'Ingresa la placa' })
  @IsNotEmpty({ message: 'Ingresa la placa' })
  @MaxLength(20, { message: 'La placa es muy larga (máximo 20)' })
  placa: string;

  @Transform(limpiar)
  @IsString({ message: 'Ingresa el destino' })
  @IsNotEmpty({ message: 'Ingresa el destino' })
  @MaxLength(150, { message: 'El destino es muy largo (máximo 150)' })
  destino: string;
}
