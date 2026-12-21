import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { CategoriasService } from '../categorias/categorias.service.js';
import { UnidadesService } from '../unidades/unidades.service.js';
import { CreateProductoDto } from './dto/create-producto.dto.js';
import { UpdateProductoDto } from './dto/update-producto.dto.js';
import { Producto } from './entities/producto.entity.js';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';
const SECUENCIA_CODIGO = 'producto_codigo_seq';

/** 1 → MP-0001. */
export function formatearCodigo(numero: number): string {
  return `MP-${String(numero).padStart(4, '0')}`;
}

@Injectable()
export class ProductosService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Producto)
    private readonly productosRepo: Repository<Producto>,
    private readonly categorias: CategoriasService,
    private readonly unidades: UnidadesService,
  ) {}

  /** La secuencia de Postgres da números únicos aunque dos personas guarden a la vez. */
  async onApplicationBootstrap() {
    await this.productosRepo.query(`CREATE SEQUENCE IF NOT EXISTS ${SECUENCIA_CODIGO} START 1`);
  }

  async create(dto: CreateProductoDto): Promise<Producto> {
    const [{ numero }] = (await this.productosRepo.query(
      `SELECT nextval('${SECUENCIA_CODIGO}') AS numero`,
    )) as { numero: string }[];
    const { categoriaId, unidadId, ...datos } = dto;
    const producto = this.productosRepo.create({
      ...datos,
      categoria: await this.categorias.findActiva(categoriaId),
      unidad: unidadId ? await this.unidades.findActiva(unidadId) : await this.unidades.porDefecto(),
      codigo: formatearCodigo(Number(numero)),
      stock: 0,
    });
    return this.guardar(producto);
  }

  findAll(): Promise<Producto[]> {
    return this.productosRepo.find({ order: { nombre: 'ASC' } });
  }

  async findOne(id: string): Promise<Producto> {
    const producto = await this.productosRepo.findOneBy({ id });
    if (!producto) {
      throw new NotFoundException(`Materia prima ${id} no encontrada`);
    }
    return producto;
  }

  async update(id: string, dto: UpdateProductoDto): Promise<Producto> {
    const producto = await this.findOne(id);
    const { categoriaId, unidadId, ...datos } = dto;
    this.productosRepo.merge(producto, datos);
    if (categoriaId) producto.categoria = await this.categorias.findActiva(categoriaId);
    // Si no cambia, se acepta aunque la unidad esté desactivada (así se puede editar lo demás).
    if (unidadId && unidadId !== producto.unidad?.id) producto.unidad = await this.unidades.findActiva(unidadId);
    return this.guardar(producto);
  }

  /** Cambia varios stocks mínimos en una sola transacción; devuelve la materia prima actualizada. */
  async guardarMinimos(minimos: { productoId: string; stockMinimo: number }[]): Promise<Producto[]> {
    const ids = new Set(minimos.map((m) => m.productoId));
    if (ids.size !== minimos.length) throw new BadRequestException('Hay materia prima repetida en la lista');
    await this.productosRepo.manager.transaction(async (manager) => {
      for (const m of minimos) {
        const r = await manager.update(Producto, { id: m.productoId }, { stockMinimo: m.stockMinimo });
        if (!r.affected) throw new NotFoundException(`Materia prima ${m.productoId} no encontrada`);
      }
    });
    return this.findAll();
  }

  async remove(id: string): Promise<void> {
    const producto = await this.findOne(id);
    try {
      await this.productosRepo.remove(producto);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_FOREIGN_KEY_VIOLATION
      ) {
        throw new ConflictException(
          `No se puede eliminar ${producto.nombre}: tiene pedidos, salidas, facturas o movimientos de inventario. Desactívala en su lugar.`,
        );
      }
      throw error;
    }
  }

  private async guardar(producto: Producto): Promise<Producto> {
    try {
      return await this.productosRepo.save(producto);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(
          `Ya existe una materia prima con el código ${producto.codigo}`,
        );
      }
      throw error;
    }
  }
}
