import { IsBoolean } from 'class-validator';

export class CambiarFacturaDto {
  /** true: el cliente quiere factura; false: no quiere y se cobra la salida directamente. */
  @IsBoolean({ message: 'Indica si el cliente quiere factura' })
  conFactura: boolean;
}
