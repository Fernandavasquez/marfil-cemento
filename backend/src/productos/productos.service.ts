import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { CreateProductoDto } from './dto/create-producto.dto.js';
import { UpdateProductoDto } from './dto/update-producto.dto.js';
import { Producto } from './entities/producto.entity.js';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

@Injectable()
export class ProductosService {
  constructor(
    @InjectRepository(Producto)
    private readonly productosRepo: Repository<Producto>,
  ) {}

  async create(dto: CreateProductoDto): Promise<Producto> {
    const producto = this.productosRepo.create(dto);
    return this.guardar(producto);
  }

  findAll(): Promise<Producto[]> {
    return this.productosRepo.find({ order: { nombre: 'ASC' } });
  }

  async findOne(id: string): Promise<Producto> {
    const producto = await this.productosRepo.findOneBy({ id });
    if (!producto) {
      throw new NotFoundException(`Producto ${id} no encontrado`);
    }
    return producto;
  }

  async update(id: string, dto: UpdateProductoDto): Promise<Producto> {
    const producto = await this.findOne(id);
    this.productosRepo.merge(producto, dto);
    return this.guardar(producto);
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
          `No se puede eliminar ${producto.nombre}: tiene notas de entrada registradas`,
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
          `Ya existe un producto con el código ${producto.codigo}`,
        );
      }
      throw error;
    }
  }
}
