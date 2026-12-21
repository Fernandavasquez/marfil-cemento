import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Not, QueryFailedError, Repository } from 'typeorm';
import { limpiarNombre } from '../categorias/categorias.service.js';
import { CreateUnidadDto } from './dto/create-unidad.dto.js';
import { UpdateUnidadDto } from './dto/update-unidad.dto.js';
import { Unidad } from './entities/unidad.entity.js';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

/**
 * Unidades iniciales: las que antes eran una lista fija. `clave` es el valor que guardaba
 * la columna anterior de la materia prima, para pasar cada una a su unidad.
 */
export const UNIDADES_INICIALES = [
  { clave: 'saco', nombre: 'Saco', plural: 'Sacos' },
  { clave: 'unidad', nombre: 'Unidad', plural: 'Unidades' },
  { clave: 'm3', nombre: 'Metro cúbico (m³)', plural: 'Metros cúbicos (m³)' },
  { clave: 'kg', nombre: 'Kilogramo', plural: 'Kilogramos' },
  { clave: 'tonelada', nombre: 'Tonelada', plural: 'Toneladas' },
];

/** Plural en español: "Saco" → "Sacos", "Unidad" → "Unidades", "Lámina" → "Láminas". */
export function pluralDe(nombre: string): string {
  if (/[aeiouáéíóú]$/i.test(nombre)) return `${nombre}s`;
  if (/z$/i.test(nombre)) return `${nombre.slice(0, -1)}ces`;
  if (/[a-z]$/i.test(nombre)) return `${nombre}es`;
  return nombre;
}

@Injectable()
export class UnidadesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(UnidadesService.name);

  constructor(
    @InjectRepository(Unidad)
    private readonly unidadesRepo: Repository<Unidad>,
  ) {}

  /** Crea las unidades iniciales (si no hay) y liga a su unidad la materia prima que aún no tiene. */
  async onApplicationBootstrap() {
    if ((await this.unidadesRepo.count()) === 0) {
      await this.unidadesRepo.save(UNIDADES_INICIALES.map(({ nombre, plural }) => this.unidadesRepo.create({ nombre, plural })));
      this.logger.log(`Unidades iniciales creadas: ${UNIDADES_INICIALES.map((u) => u.nombre).join(', ')}`);
    }
    // La columna anterior "unidad" guardaba la clave (saco, unidad…); se pasa a unidad_id una sola vez.
    for (const { clave, nombre } of UNIDADES_INICIALES) {
      await this.unidadesRepo.query(
        `UPDATE productos SET unidad_id = u.id FROM unidades u
         WHERE productos.unidad_id IS NULL AND productos.unidad::text = $1 AND u.nombre = $2`,
        [clave, nombre],
      );
    }
  }

  async create(dto: CreateUnidadDto): Promise<Unidad> {
    const nombre = limpiarNombre(dto.nombre);
    await this.exigirNombreLibre(nombre);
    const plural = limpiarNombre(dto.plural ?? '') || pluralDe(nombre);
    const guardada = await this.guardar(this.unidadesRepo.create({ nombre, plural }));
    return this.findOne(guardada.id);
  }

  /** Todas, con cuánta materia prima usa cada una. */
  async findAll(): Promise<Unidad[]> {
    return this.conTotales(await this.unidadesRepo.find({ order: { nombre: 'ASC' } }));
  }

  async findOne(id: string): Promise<Unidad> {
    const unidad = await this.unidadesRepo.findOneBy({ id });
    if (!unidad) throw new NotFoundException(`Unidad ${id} no encontrada`);
    const [conTotal] = await this.conTotales([unidad]);
    return conTotal!;
  }

  /** Para asignarla a materia prima: debe existir y estar activa. */
  async findActiva(id: string): Promise<Unidad> {
    const unidad = await this.unidadesRepo.findOneBy({ id });
    if (!unidad) throw new BadRequestException('La unidad de medida seleccionada no existe');
    if (!unidad.activo) throw new BadRequestException(`La unidad ${unidad.nombre} está desactivada`);
    return unidad;
  }

  /** La unidad "Unidad", para materia prima creada sin elegir una (si existe y está activa). */
  async porDefecto(): Promise<Unidad> {
    const unidad = await this.unidadesRepo.findOneBy({ nombre: 'Unidad', activo: true });
    if (!unidad) throw new BadRequestException('Elige la unidad de medida');
    return unidad;
  }

  async update(id: string, dto: UpdateUnidadDto): Promise<Unidad> {
    const unidad = await this.findOne(id);
    if (dto.nombre !== undefined) {
      dto.nombre = limpiarNombre(dto.nombre);
      await this.exigirNombreLibre(dto.nombre, id);
    }
    if (dto.plural !== undefined) dto.plural = limpiarNombre(dto.plural) || pluralDe(dto.nombre ?? unidad.nombre);
    // Si cambia el nombre y el plural no se tocó, se rehace el plural solo cuando seguía el automático.
    else if (dto.nombre !== undefined && unidad.plural === pluralDe(unidad.nombre)) dto.plural = pluralDe(dto.nombre);
    this.unidadesRepo.merge(unidad, dto);
    delete unidad.totalProductos;
    await this.guardar(unidad);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const unidad = await this.findOne(id);
    try {
      await this.unidadesRepo.delete({ id });
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === PG_FOREIGN_KEY_VIOLATION) {
        throw new ConflictException(`No se puede eliminar ${unidad.nombre}: la usa materia prima. Desactívala en su lugar.`);
      }
      throw error;
    }
  }

  private async conTotales(unidades: Unidad[]): Promise<Unidad[]> {
    if (!unidades.length) return unidades;
    const filas = (await this.unidadesRepo.query(
      'SELECT unidad_id AS id, COUNT(*)::int AS total FROM productos WHERE unidad_id = ANY($1) GROUP BY unidad_id',
      [unidades.map((u) => u.id)],
    )) as { id: string; total: number }[];
    const totales = new Map(filas.map((f) => [f.id, f.total]));
    for (const u of unidades) u.totalProductos = totales.get(u.id) ?? 0;
    return unidades;
  }

  /** "saco" y "Saco" cuentan como la misma unidad. */
  private async exigirNombreLibre(nombre: string, exceptoId?: string) {
    const existe = await this.unidadesRepo.findOneBy({
      nombre: ILike(nombre.replace(/[\\%_]/g, '\\$&')),
      ...(exceptoId ? { id: Not(exceptoId) } : {}),
    });
    if (existe) throw new ConflictException(`Ya existe la unidad ${existe.nombre}`);
  }

  private async guardar(unidad: Unidad): Promise<Unidad> {
    try {
      return await this.unidadesRepo.save(unidad);
    } catch (error) {
      if (error instanceof QueryFailedError && (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION) {
        throw new ConflictException(`Ya existe la unidad ${unidad.nombre}`);
      }
      throw error;
    }
  }
}
