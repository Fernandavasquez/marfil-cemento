import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, ILike, Not, QueryFailedError, Repository } from 'typeorm';
import { limpiarNombre } from '../categorias/categorias.service.js';
import { CreateBancoDto } from './dto/create-banco.dto.js';
import { UpdateBancoDto } from './dto/update-banco.dto.js';
import { Banco } from './entities/banco.entity.js';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

@Injectable()
export class BancosService {
  constructor(
    @InjectRepository(Banco)
    private readonly bancosRepo: Repository<Banco>,
  ) {}

  async create(dto: CreateBancoDto): Promise<Banco> {
    const nombre = limpiarNombre(dto.nombre);
    await this.exigirNombreLibre(nombre);
    return this.guardar(this.bancosRepo.create({ ...dto, nombre, cuenta: dto.cuenta.trim() }));
  }

  findAll(): Promise<Banco[]> {
    return this.bancosRepo.find({ order: { nombre: 'ASC' } });
  }

  async findOne(id: string): Promise<Banco> {
    const banco = await this.bancosRepo.findOneBy({ id });
    if (!banco) throw new NotFoundException(`Banco ${id} no encontrado`);
    return banco;
  }

  async update(id: string, dto: UpdateBancoDto): Promise<Banco> {
    const banco = await this.findOne(id);
    if (dto.nombre !== undefined) {
      dto.nombre = limpiarNombre(dto.nombre);
      await this.exigirNombreLibre(dto.nombre, id);
    }
    if (dto.cuenta !== undefined) dto.cuenta = dto.cuenta.trim();
    this.bancosRepo.merge(banco, dto);
    return this.guardar(banco);
  }

  async remove(id: string): Promise<void> {
    const banco = await this.findOne(id);
    try {
      await this.bancosRepo.delete({ id });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_FOREIGN_KEY_VIOLATION
      ) {
        throw new ConflictException(
          `No se puede eliminar ${banco.nombre}: tiene notas de entrada. Desactívalo en su lugar.`,
        );
      }
      throw error;
    }
  }

  /**
   * El banco elegido para un pedido: debe existir y estar activo. Con `permitirInactivo`
   * se acepta uno desactivado (al editar un pedido que ya lo usaba).
   */
  async paraPedido(manager: EntityManager, id: string, permitirInactivo = false): Promise<Banco> {
    const banco = await manager.findOneBy(Banco, { id });
    if (!banco) throw new BadRequestException('El banco seleccionado no existe');
    if (!banco.activo && !permitirInactivo) {
      throw new BadRequestException(`El banco ${banco.nombre} está desactivado`);
    }
    return banco;
  }

  /** "bi" y "BI" cuentan como el mismo banco. */
  private async exigirNombreLibre(nombre: string, exceptoId?: string) {
    const existe = await this.bancosRepo.findOneBy({
      nombre: ILike(nombre.replace(/[\\%_]/g, '\\$&')),
      ...(exceptoId ? { id: Not(exceptoId) } : {}),
    });
    if (existe) throw new ConflictException(`Ya existe el banco ${existe.nombre}`);
  }

  private async guardar(banco: Banco): Promise<Banco> {
    try {
      return await this.bancosRepo.save(banco);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(`Ya existe el banco ${banco.nombre}`);
      }
      throw error;
    }
  }
}
