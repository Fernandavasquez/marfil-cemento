import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, QueryFailedError, Repository, type FindOptionsWhere } from 'typeorm';
import { ProductosService } from '../productos/productos.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import { CreateNotaEntradaDto } from './dto/create-nota-entrada.dto.js';
import type { FiltroNotasDto } from './dto/filtro-notas.dto.js';
import { UpdateNotaEntradaDto } from './dto/update-nota-entrada.dto.js';
import { EstadoNotaEntrada, NotaEntrada } from './entities/nota-entrada.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

/**
 * cantidad × precio, redondeado a centavos. Se calcula con enteros (el precio
 * tiene hasta 4 decimales) para evitar errores de coma flotante: 7 × 1.005 = 7.04.
 */
export function calcularSubtotal(cantidad: number, precioUnitario: number): number {
  const precioDiezmilesimos = Math.round(precioUnitario * 10_000);
  const totalDiezmilesimos = cantidad * precioDiezmilesimos;
  return Math.round(totalDiezmilesimos / 100) / 100;
}

@Injectable()
export class NotasEntradaService {
  constructor(
    @InjectRepository(NotaEntrada)
    private readonly notasRepo: Repository<NotaEntrada>,
    private readonly productos: ProductosService,
  ) {}

  async create(dto: CreateNotaEntradaDto, usuario: Usuario): Promise<NotaEntrada> {
    const { productoId, ...datos } = dto;
    const nota = this.notasRepo.create({
      ...datos,
      producto: await this.productos.findOne(productoId),
      subtotal: calcularSubtotal(dto.cantidad, dto.precioUnitario),
      registradoPor: usuario,
    });
    const guardada = await this.guardar(nota);
    return this.findOne(guardada.id);
  }

  findAll({ estado, formaPago, numeroPedido }: FiltroNotasDto = {}): Promise<NotaEntrada[]> {
    const where: FindOptionsWhere<NotaEntrada> = {};
    if (estado) where.estado = estado;
    if (formaPago) where.formaPago = formaPago;
    // Solo dígitos: el número de pedido no lleva letras, y así no entran comodines de LIKE.
    const busqueda = numeroPedido?.replace(/\D/g, '');
    if (busqueda) where.numeroPedido = ILike(`%${busqueda}%`);
    return this.notasRepo.find({ where, order: { creadoEn: 'DESC' } });
  }

  async findOne(id: string): Promise<NotaEntrada> {
    const nota = await this.notasRepo.findOneBy({ id });
    if (!nota) throw new NotFoundException(`Nota de entrada ${id} no encontrada`);
    return nota;
  }

  async update(id: string, dto: UpdateNotaEntradaDto): Promise<NotaEntrada> {
    const nota = await this.findOne(id);
    this.exigirPendiente(nota, 'editar');
    const { productoId, ...datos } = dto;
    this.notasRepo.merge(nota, datos);
    if (productoId) nota.producto = await this.productos.findOne(productoId);
    nota.subtotal = calcularSubtotal(nota.cantidad, nota.precioUnitario);
    await this.guardar(nota);
    return this.findOne(id);
  }

  /** Marca que el piloto ya recogió el pedido. No toca el inventario. */
  async liberar(id: string, usuario: Usuario): Promise<NotaEntrada> {
    const nota = await this.findOne(id);
    // Actualización condicional: si dos personas liberan a la vez, solo una gana.
    const resultado = await this.notasRepo.update(
      { id, estado: EstadoNotaEntrada.PENDIENTE },
      {
        estado: EstadoNotaEntrada.LIBERADO,
        liberadoEn: new Date(),
        liberadoPor: { id: usuario.id },
      },
    );
    if (!resultado.affected) {
      throw new ConflictException(`El pedido ${nota.numeroPedido} ya fue liberado`);
    }
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    const nota = await this.findOne(id);
    this.exigirPendiente(nota, 'eliminar');
    await this.notasRepo.remove(nota);
  }

  private exigirPendiente(nota: NotaEntrada, accion: string) {
    if (nota.estado !== EstadoNotaEntrada.PENDIENTE) {
      throw new ConflictException(
        `No se puede ${accion} el pedido ${nota.numeroPedido}: ya fue liberado`,
      );
    }
  }

  private async guardar(nota: NotaEntrada): Promise<NotaEntrada> {
    try {
      return await this.notasRepo.save(nota);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(
          `Ya existe una nota de entrada con el pedido ${nota.numeroPedido}`,
        );
      }
      throw error;
    }
  }
}
