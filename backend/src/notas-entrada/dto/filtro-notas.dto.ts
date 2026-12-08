import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { EstadoNotaEntrada, FormaPago } from '../entities/nota-entrada.entity.js';

export class FiltroNotasDto {
  @IsOptional()
  @IsEnum(EstadoNotaEntrada, { message: 'estado debe ser pendiente o liberado' })
  estado?: EstadoNotaEntrada;

  @IsOptional()
  @IsEnum(FormaPago, { message: 'formaPago debe ser abasto o nota_credito' })
  formaPago?: FormaPago;

  /** Busca pedidos cuyo número contenga este texto. */
  @IsOptional()
  @IsString()
  @MaxLength(30)
  numeroPedido?: string;
}
