import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getEstado() {
    return { estado: 'ok', servicio: 'marfil-cemento-api' };
  }
}
