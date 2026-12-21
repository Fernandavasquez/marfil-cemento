import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import type { CategoriasService } from '../categorias/categorias.service.js';
import type { UnidadesService } from '../unidades/unidades.service.js';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { CreateProductoDto } from './dto/create-producto.dto.js';
import type { Producto } from './entities/producto.entity.js';
import { ProductoPolicy } from './producto.policy.js';
import { formatearCodigo, ProductosService } from './productos.service.js';

describe('formatearCodigo', () => {
  it('genera códigos MP con cuatro dígitos', () => {
    expect(formatearCodigo(1)).toBe('MP-0001');
    expect(formatearCodigo(42)).toBe('MP-0042');
    expect(formatearCodigo(12345)).toBe('MP-12345');
  });
});

describe('ProductosService.create', () => {
  it('asigna el código de la secuencia y empieza con stock 0', async () => {
    const repo = {
      query: vi.fn().mockResolvedValue([{ numero: '7' }]),
      create: vi.fn((datos: Partial<Producto>) => datos),
      save: vi.fn((p: Producto) => Promise.resolve(p)),
    };
    const cemento = { id: 'c-1', nombre: 'Cemento', activo: true };
    const categorias = { findActiva: vi.fn().mockResolvedValue(cemento) };
    const unidad = { id: 'u-1', nombre: 'Unidad', plural: 'Unidades', activo: true };
    const unidades = { findActiva: vi.fn(), porDefecto: vi.fn().mockResolvedValue(unidad) };
    const service = new ProductosService(
      repo as unknown as Repository<Producto>,
      categorias as unknown as CategoriasService,
      unidades as unknown as UnidadesService,
    );
    const creado = await service.create({
      nombre: 'Cemento UGC 42.5 kg',
      categoriaId: '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60',
      precioCompra: 74.48,
      precioVenta: 82,
    });
    expect(creado.codigo).toBe('MP-0007');
    expect(creado.stock).toBe(0);
    expect(creado.categoria).toBe(cemento);
    // Sin elegir unidad, queda en "Unidad".
    expect(creado.unidad).toBe(unidad);
    expect(unidades.findActiva).not.toHaveBeenCalled();
  });
});

describe('CreateProductoDto', () => {
  const base = {
    nombre: 'Arena de río',
    categoriaId: '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60',
    precioCompra: 100,
    precioVenta: 130,
  };
  const errores = (datos: object) =>
    validate(plainToInstance(CreateProductoDto, datos), {
      whitelist: true,
      forbidNonWhitelisted: true,
    }).then((e) => e.map((x) => x.property).sort());

  it('acepta nombre, categoría y precios', async () => {
    expect(await errores(base)).toEqual([]);
  });

  it('exige la categoría', async () => {
    const { categoriaId: _sin, ...sinCategoria } = base;
    expect(await errores(sinCategoria)).toEqual(['categoriaId']);
  });

  it('la unidad se elige por id (ya no la lista fija anterior)', async () => {
    expect(await errores({ ...base, unidadId: '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60' })).toEqual([]);
    expect(await errores({ ...base, unidadId: 'saco' })).toEqual(['unidadId']);
    expect(await errores({ ...base, unidad: 'saco' })).toEqual(['unidad']);
  });

  it('no deja escribir el código ni el stock a mano', async () => {
    expect(await errores({ ...base, codigo: 'X-1', stock: 50 })).toEqual(['codigo', 'stock']);
  });
});

describe('ProductoPolicy', () => {
  const policy = new ProductoPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;

  it('admin y secretaria gestionan; los demás solo consultan', () => {
    expect(policy.gestionar(con(RolUsuario.ADMIN))).toBe(true);
    expect(policy.gestionar(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.gestionar(con(RolUsuario.BODEGUERO))).toBe(false);
    expect(policy.gestionar(con(RolUsuario.VENDEDOR))).toBe(false);
  });

  it('solo el admin elimina', () => {
    expect(policy.eliminar(con(RolUsuario.ADMIN))).toBe(true);
    expect(policy.eliminar(con(RolUsuario.SECRETARIA))).toBe(false);
  });
});
