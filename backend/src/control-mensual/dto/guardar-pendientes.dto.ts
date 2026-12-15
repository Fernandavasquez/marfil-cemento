import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsUUID, Matches, Max, Min, ValidateNested } from 'class-validator';
import { PATRON_MES } from './consulta-mes.dto.js';

export class ValorPendienteDto {
  @IsUUID('4')
  productoId: string;

  /** null o vacío: quitar el restante inicial de esta materia prima. */
  @IsOptional()
  @IsInt({ message: 'El restante debe ser un número entero' })
  @Min(-10_000_000)
  @Max(10_000_000)
  cantidad?: number | null;
}

export class GuardarPendientesDto {
  @Matches(PATRON_MES, { message: 'El mes debe ser AAAA-MM' })
  mes: string;

  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ValorPendienteDto)
  valores: ValorPendienteDto[];
}
