import { Matches } from 'class-validator';

export const PATRON_MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export class ConsultaMesDto {
  @Matches(PATRON_MES, { message: 'El mes debe ser AAAA-MM' })
  mes: string;
}
