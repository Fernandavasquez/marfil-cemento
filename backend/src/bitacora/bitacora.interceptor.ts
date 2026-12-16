import { Injectable, Logger, type CallHandler, type ExecutionContext, type NestInterceptor } from '@nestjs/common';
import { AuthenticationContext } from '@nestjs/authentication';
import { InjectRepository } from '@nestjs/typeorm';
import { from, switchMap, tap, type Observable } from 'rxjs';
import { Repository } from 'typeorm';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { ACCIONES, ANTES_DE_BORRAR, detalleDe, referenciaDe } from './acciones.js';
import { RegistroBitacora } from './entities/registro-bitacora.entity.js';

const METODOS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Peticion {
  method: string;
  route?: { path?: string };
  originalUrl?: string;
  params?: Record<string, string>;
  body?: Record<string, unknown>;
}

/**
 * Anota en la bitácora cada cambio que termina bien. Si anotarlo falla, la
 * operación del usuario no se afecta: solo queda el error en el registro del servidor.
 */
@Injectable()
export class BitacoraInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Bitacora');

  constructor(
    @InjectRepository(RegistroBitacora)
    private readonly repo: Repository<RegistroBitacora>,
    private readonly auth: AuthenticationContext,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Peticion>();
    const ruta = (req.route?.path ?? '').replace(/^\/api/, '');
    const clave = `${req.method} ${ruta}`;
    const accion = ACCIONES[clave];
    if (!METODOS.has(req.method) || !accion) return next.handle();
    const usuario = this.auth.user as Usuario | null;
    const params = req.params ?? {};
    const cuerpo = req.body;
    const consulta = ANTES_DE_BORRAR[clave];
    const previa: Promise<string> =
      consulta && params.id && UUID.test(params.id)
        ? this.repo.manager
            .query(consulta, [params.id])
            .then((filas: { ref: string | null }[]) => filas[0]?.ref ?? '')
            .catch(() => '')
        : Promise.resolve('');
    return from(previa).pipe(switchMap((antes) => next.handle().pipe(
      tap((respuesta) => {
        if (!usuario) return;
        const r = respuesta && typeof respuesta === 'object' && !Array.isArray(respuesta) ? (respuesta as Record<string, unknown>) : null;
        const entidad = params.id ?? (typeof r?.id === 'string' ? r.id : null);
        this.repo
          .insert({
            usuarioId: usuario.id,
            usuarioNombre: usuario.nombre ?? '',
            rol: String(usuario.rol ?? ''),
            modulo: accion.modulo,
            accion: accion.accion,
            referencia: (antes || referenciaDe(clave, r, cuerpo, params)).slice(0, 200),
            detalle: detalleDe(clave, cuerpo),
            entidadId: entidad && UUID.test(entidad) ? entidad : null,
            metodo: req.method,
            ruta: (req.originalUrl ?? ruta).split('?')[0]!.slice(0, 200),
          })
          .catch((e: unknown) => this.logger.error(`No se pudo anotar "${accion.accion}": ${String(e)}`));
      }),
    )));
  }
}
