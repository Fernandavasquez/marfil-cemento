import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsUUID, Max, Min, ValidateNested } from 'class-validator';

export class MinimoDto {
  @IsUUID('4')
  productoId: string;

  @IsInt({ message: 'El stock mínimo debe ser un número entero' })
  @Min(0, { message: 'El stock mínimo no puede ser negativo' })
  @Max(10_000_000)
  stockMinimo: number;
}

/** Varios mínimos a la vez, desde la tabla "Mínimos y por pedir". */
export class GuardarMinimosDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'No hay cambios que guardar' })
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => MinimoDto)
  minimos: MinimoDto[];
}
