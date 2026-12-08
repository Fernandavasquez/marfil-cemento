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
import { CreateCategoriaDto } from './dto/create-categoria.dto.js';
import { UpdateCategoriaDto } from './dto/update-categoria.dto.js';
import { Categoria } from './entities/categoria.entity.js';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

/** Categorías iniciales: se crean solo si la tabla está vacía. */
export const CATEGORIAS_INICIALES = ['Cemento', 'Arena', 'Piedrín', 'Block', 'Hierro', 'Cal', 'Otros'];

/** Quita espacios de más: "  arena   fina " → "arena fina". */
export const limpiarNombre = (nombre: string) => nombre.trim().replace(/\s+/g, ' ');

@Injectable()
export class CategoriasService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CategoriasService.name);

  constructor(
    @InjectRepository(Categoria)
    private readonly categoriasRepo: Repository<Categoria>,
  ) {}

  async onApplicationBootstrap() {
    if ((await this.categoriasRepo.count()) > 0) return;
    await this.categoriasRepo.save(CATEGORIAS_INICIALES.map((nombre) => this.categoriasRepo.create({ nombre })));
    this.logger.log(`Categorías iniciales creadas: ${CATEGORIAS_INICIALES.join(', ')}`);
  }

  async create(dto: CreateCategoriaDto): Promise<Categoria> {
    const nombre = limpiarNombre(dto.nombre);
    await this.exigirNombreLibre(nombre);
    const categoria = this.categoriasRepo.create({ ...dto, nombre });
    const guardada = await this.guardar(categoria);
    return this.findOne(guardada.id);
  }

  /** Todas, con cuánta materia prima tiene cada una. */
  async findAll(): Promise<Categoria[]> {
    const categorias = await this.categoriasRepo.find({ order: { nombre: 'ASC' } });
    return this.conTotales(categorias);
  }

  async findOne(id: string): Promise<Categoria> {
    const categoria = await this.categoriasRepo.findOneBy({ id });
    if (!categoria) throw new NotFoundException(`Categoría ${id} no encontrada`);
    const [conTotal] = await this.conTotales([categoria]);
    return conTotal;
  }

  /** Para asignarla a materia prima: debe existir y estar activa. */
  async findActiva(id: string): Promise<Categoria> {
    const categoria = await this.categoriasRepo.findOneBy({ id });
    if (!categoria) throw new BadRequestException('La categoría seleccionada no existe');
    if (!categoria.activo) {
      throw new BadRequestException(`La categoría ${categoria.nombre} está desactivada`);
    }
    return categoria;
  }

  async update(id: string, dto: UpdateCategoriaDto): Promise<Categoria> {
    const categoria = await this.findOne(id);
    if (dto.nombre !== undefined) {
      dto.nombre = limpiarNombre(dto.nombre);
      await this.exigirNombreLibre(dto.nombre, id);
    }
    this.categoriasRepo.merge(categoria, dto);
    delete categoria.totalProductos;
    await this.guardar(categoria);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const categoria = await this.findOne(id);
    try {
      await this.categoriasRepo.delete({ id });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_FOREIGN_KEY_VIOLATION
      ) {
        throw new ConflictException(
          `No se puede eliminar ${categoria.nombre}: tiene materia prima. Desactívala en su lugar.`,
        );
      }
      throw error;
    }
  }

  /** Agrega a cada categoría cuánta materia prima la usa, con una sola consulta. */
  private async conTotales(categorias: Categoria[]): Promise<Categoria[]> {
    if (categorias.length === 0) return categorias;
    const filas = (await this.categoriasRepo.query(
      'SELECT categoria_id AS id, COUNT(*)::int AS total FROM productos WHERE categoria_id = ANY($1) GROUP BY categoria_id',
      [categorias.map((c) => c.id)],
    )) as { id: string; total: number }[];
    const totales = new Map(filas.map((f) => [f.id, f.total]));
    for (const c of categorias) c.totalProductos = totales.get(c.id) ?? 0;
    return categorias;
  }

  /** "cemento" y "Cemento" cuentan como la misma categoría. */
  private async exigirNombreLibre(nombre: string, exceptoId?: string) {
    const existe = await this.categoriasRepo.findOneBy({
      nombre: ILike(nombre.replace(/[\\%_]/g, '\\$&')),
      ...(exceptoId ? { id: Not(exceptoId) } : {}),
    });
    if (existe) throw new ConflictException(`Ya existe la categoría ${existe.nombre}`);
  }

  private async guardar(categoria: Categoria): Promise<Categoria> {
    try {
      return await this.categoriasRepo.save(categoria);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(`Ya existe la categoría ${categoria.nombre}`);
      }
      throw error;
    }
  }
}
