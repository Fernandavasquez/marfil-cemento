import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, QueryFailedError, Repository } from 'typeorm';
import { limpiarNombre } from '../categorias/categorias.service.js';
import { CreateClienteDto } from './dto/create-cliente.dto.js';
import { UpdateClienteDto } from './dto/update-cliente.dto.js';
import { CONSUMIDOR_FINAL, Cliente } from './entities/cliente.entity.js';
import { nitValido, normalizarNit } from './nit.js';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

/** Texto opcional: vacío se guarda como null. */
const opcional = (valor: string | undefined) => {
  if (valor === undefined) return undefined;
  const limpio = limpiarNombre(valor);
  return limpio === '' ? null : limpio;
};

@Injectable()
export class ClientesService {
  constructor(
    @InjectRepository(Cliente)
    private readonly clientesRepo: Repository<Cliente>,
  ) {}

  async create(dto: CreateClienteDto): Promise<Cliente> {
    const datos = this.limpiar(dto);
    await this.exigirNitLibre(datos.nit!);
    return this.guardar(this.clientesRepo.create(datos));
  }

  findAll(): Promise<Cliente[]> {
    return this.clientesRepo.find({ order: { nombre: 'ASC' } });
  }

  async findOne(id: string): Promise<Cliente> {
    const cliente = await this.clientesRepo.findOneBy({ id });
    if (!cliente) throw new NotFoundException(`Cliente ${id} no encontrado`);
    return cliente;
  }

  async update(id: string, dto: UpdateClienteDto): Promise<Cliente> {
    const cliente = await this.findOne(id);
    const datos = this.limpiar(dto);
    if (datos.nit !== undefined) await this.exigirNitLibre(datos.nit, id);
    this.clientesRepo.merge(cliente, datos);
    return this.guardar(cliente);
  }

  async remove(id: string): Promise<void> {
    const cliente = await this.findOne(id);
    try {
      await this.clientesRepo.delete({ id });
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_FOREIGN_KEY_VIOLATION
      ) {
        throw new ConflictException(
          `No se puede eliminar a ${cliente.nombre}: tiene salidas o facturas. Desactívalo en su lugar.`,
        );
      }
      throw error;
    }
  }

  /** Limpia espacios, normaliza el NIT y revisa su forma. */
  private limpiar(dto: UpdateClienteDto): Partial<Cliente> {
    const datos: Partial<Cliente> = {};
    if (dto.nombre !== undefined) {
      datos.nombre = limpiarNombre(dto.nombre);
      if (!datos.nombre) throw new BadRequestException('Ingresa el nombre del cliente');
    }
    if (dto.nit !== undefined) {
      datos.nit = normalizarNit(dto.nit);
      if (!nitValido(datos.nit)) {
        throw new BadRequestException(
          `El NIT ${dto.nit.trim()} no es válido: solo números, con una K opcional al final (o C/F).`,
        );
      }
    }
    const telefono = opcional(dto.telefono);
    if (telefono !== undefined) datos.telefono = telefono;
    const direccion = opcional(dto.direccion);
    if (direccion !== undefined) datos.direccion = direccion;
    if (dto.activo !== undefined) datos.activo = dto.activo;
    return datos;
  }

  private async exigirNitLibre(nit: string, exceptoId?: string) {
    if (nit === CONSUMIDOR_FINAL) return;
    const existe = await this.clientesRepo.findOneBy({
      nit,
      ...(exceptoId ? { id: Not(exceptoId) } : {}),
    });
    if (existe) throw new ConflictException(`El NIT ${nit} ya es del cliente ${existe.nombre}`);
  }

  private async guardar(cliente: Cliente): Promise<Cliente> {
    try {
      return await this.clientesRepo.save(cliente);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(`Ya existe un cliente con el NIT ${cliente.nit}`);
      }
      throw error;
    }
  }
}
