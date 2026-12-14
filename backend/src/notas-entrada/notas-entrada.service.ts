import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, QueryFailedError, Repository, type FindOptionsWhere } from 'typeorm';
import { ProductosService } from '../productos/productos.service.js';
import type { Usuario } from '../usuarios/entities/usuario.entity.js';
import type { Producto } from '../productos/entities/producto.entity.js';
import type { CreateNotaEntradaDto, LineaNotaEntradaDto } from './dto/create-nota-entrada.dto.js';
import type { FiltroNotasDto } from './dto/filtro-notas.dto.js';
import type { UpdateNotaEntradaDto } from './dto/update-nota-entrada.dto.js';
import { NotaEntradaLinea } from './entities/nota-entrada-linea.entity.js';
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

/** Suma subtotales en centavos enteros para no acumular errores de coma flotante. */
export function calcularTotal(subtotales: number[]): number {
  return subtotales.reduce((centavos, s) => centavos + Math.round(s * 100), 0) / 100;
}

@Injectable()
export class NotasEntradaService {
  constructor(
    @InjectRepository(NotaEntrada)
    private readonly notasRepo: Repository<NotaEntrada>,
    private readonly productos: ProductosService,
  ) {}

  async create(dto: CreateNotaEntradaDto, usuario: Usuario): Promise<NotaEntrada> {
    const { lineas, ...datos } = dto;
    const nuevas = await this.armarLineas(lineas);
    const nota = this.notasRepo.create({
      ...datos,
      lineas: nuevas,
      total: calcularTotal(nuevas.map((l) => l.subtotal)),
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
    return this.notasRepo.find({
      where,
      order: { creadoEn: 'DESC', lineas: { orden: 'ASC' } },
    });
  }

  async findOne(id: string): Promise<NotaEntrada> {
    const nota = await this.notasRepo.findOne({
      where: { id },
      order: { lineas: { orden: 'ASC' } },
    });
    if (!nota) throw new NotFoundException(`Nota de entrada ${id} no encontrada`);
    return nota;
  }

  async update(id: string, dto: UpdateNotaEntradaDto): Promise<NotaEntrada> {
    const nota = await this.findOne(id);
    this.exigirPendiente(nota, 'editar');
    const { lineas, ...datos } = dto;
    this.notasRepo.merge(nota, datos);
    if (!lineas) {
      await this.guardar(nota);
      return this.findOne(id);
    }
    // Las materias primas que ya estaban en el pedido se aceptan aunque luego se desactivaran.
    const yaEnPedido = new Set(nota.lineas.map((l) => l.producto.id));
    const nuevas = await this.armarLineas(lineas, yaEnPedido);
    nota.total = calcularTotal(nuevas.map((l) => l.subtotal));
    // Reemplaza todas las líneas en una transacción: o cambia todo o nada.
    await this.notasRepo.manager.transaction(async (manager) => {
      await manager.delete(NotaEntradaLinea, { nota: { id } });
      const { lineas: _anteriores, ...sinLineas } = nota;
      await this.guardar({ ...sinLineas, lineas: nuevas } as NotaEntrada, manager.getRepository(NotaEntrada));
    });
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

  /** Valida las líneas (materia prima existente, activa y sin repetir) y calcula subtotales. */
  private async armarLineas(
    lineas: LineaNotaEntradaDto[],
    permitidasInactivas: Set<string> = new Set(),
  ): Promise<NotaEntradaLinea[]> {
    const vistos = new Set<string>();
    const productos: Producto[] = [];
    for (const linea of lineas) {
      const producto = await this.productos.findOne(linea.productoId);
      if (vistos.has(producto.id)) {
        throw new BadRequestException(
          `${producto.nombre} está repetida en el pedido: súmala en una sola línea`,
        );
      }
      if (!producto.activo && !permitidasInactivas.has(producto.id)) {
        throw new BadRequestException(`${producto.nombre} está desactivada`);
      }
      vistos.add(producto.id);
      productos.push(producto);
    }
    return lineas.map((linea, i) =>
      Object.assign(new NotaEntradaLinea(), {
        orden: i + 1,
        producto: productos[i],
        cantidad: linea.cantidad,
        precioUnitario: linea.precioUnitario,
        subtotal: calcularSubtotal(linea.cantidad, linea.precioUnitario),
      }),
    );
  }

  private exigirPendiente(nota: NotaEntrada, accion: string) {
    if (nota.estado !== EstadoNotaEntrada.PENDIENTE) {
      throw new ConflictException(
        `No se puede ${accion} el pedido ${nota.numeroPedido}: ya fue liberado`,
      );
    }
  }

  private async guardar(
    nota: NotaEntrada,
    repo: Repository<NotaEntrada> = this.notasRepo,
  ): Promise<NotaEntrada> {
    try {
      return await repo.save(nota);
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
