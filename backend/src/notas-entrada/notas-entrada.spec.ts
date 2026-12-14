import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { NotaEntradaPolicy } from './nota-entrada.policy.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import type { ProductosService } from '../productos/productos.service.js';
import { CreateNotaEntradaDto } from './dto/create-nota-entrada.dto.js';
import { EstadoNotaEntrada, FormaPago, type NotaEntrada } from './entities/nota-entrada.entity.js';
import { calcularSubtotal, calcularTotal, NotasEntradaService } from './notas-entrada.service.js';
import type { Producto } from '../productos/entities/producto.entity.js';

describe('calcularSubtotal', () => {
  it('coincide con el pedido de Cementos Progreso', () => {
    expect(calcularSubtotal(630, 74.48)).toBe(46922.4);
  });

  it('redondea a centavos', () => {
    expect(calcularSubtotal(3, 0.3333)).toBe(1);
    expect(calcularSubtotal(7, 1.005)).toBe(7.04);
  });
});

describe('calcularTotal', () => {
  it('suma en centavos sin errores de coma flotante', () => {
    expect(calcularTotal([0.1, 0.2])).toBe(0.3);
    expect(calcularTotal([46922.4, 1500.05])).toBe(48422.45);
    expect(calcularTotal([])).toBe(0);
  });
});

describe('NotasEntradaService.create (varias materias primas)', () => {
  const cemento = { id: 'a', nombre: 'Cemento UGC', activo: true } as Producto;
  const cal = { id: 'b', nombre: 'Cal', activo: true } as Producto;
  const arena = { id: 'c', nombre: 'Arena', activo: false } as Producto;
  const usuario = { id: 'u' } as Usuario;
  const base = {
    numeroPedido: '0112697063',
    lugarEntrega: 'RECOGE SN GABRIEL',
    formaPago: FormaPago.ABASTO,
    banco: 'BI',
    cuenta: 'ABASTO CEMPRO',
    autorizacion: '300072',
  };

  const crear = () => {
    const repo = {
      create: vi.fn((datos: object) => datos),
      save: vi.fn(async (nota: object) => ({ ...nota, id: 'n1' })),
      findOne: vi.fn(async () => ({ id: 'n1' })),
    };
    const productos = {
      findOne: vi.fn(async (id: string) => [cemento, cal, arena].find((p) => p.id === id)!),
    };
    const service = new NotasEntradaService(
      repo as unknown as Repository<NotaEntrada>,
      productos as unknown as ProductosService,
    );
    return { repo, service };
  };

  it('guarda cada línea con su subtotal y el total del pedido', async () => {
    const { repo, service } = crear();
    await service.create(
      {
        ...base,
        lineas: [
          { productoId: 'a', cantidad: 630, precioUnitario: 74.48 },
          { productoId: 'b', cantidad: 10, precioUnitario: 150.005 },
        ],
      },
      usuario,
    );
    const guardada = repo.save.mock.calls[0][0] as NotaEntrada;
    expect(guardada.lineas.map((l) => [l.orden, l.producto.id, l.subtotal])).toEqual([
      [1, 'a', 46922.4],
      [2, 'b', 1500.05],
    ]);
    expect(guardada.total).toBe(48422.45);
  });

  it('rechaza la misma materia prima dos veces', async () => {
    const { repo, service } = crear();
    const linea = { productoId: 'a', cantidad: 1, precioUnitario: 1 };
    await expect(service.create({ ...base, lineas: [linea, linea] }, usuario)).rejects.toThrow(
      /repetida/,
    );
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('rechaza materia prima desactivada', async () => {
    const { service } = crear();
    await expect(
      service.create(
        { ...base, lineas: [{ productoId: 'c', cantidad: 1, precioUnitario: 1 }] },
        usuario,
      ),
    ).rejects.toThrow(/desactivada/);
  });
});

describe('NotaEntradaPolicy', () => {
  const policy = new NotaEntradaPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;

  it('secretaria y admin registran; los demás no', () => {
    expect(policy.registrar(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.registrar(con(RolUsuario.ADMIN))).toBe(true);
    expect(policy.registrar(con(RolUsuario.BODEGUERO))).toBe(false);
    expect(policy.registrar(con(RolUsuario.VENDEDOR))).toBe(false);
  });

  it('solo el admin libera', () => {
    expect(policy.liberar(con(RolUsuario.ADMIN))).toBe(true);
    expect(policy.liberar(con(RolUsuario.SECRETARIA))).toBe(false);
  });

  it('el vendedor no ve los pedidos', () => {
    expect(policy.ver(con(RolUsuario.BODEGUERO))).toBe(true);
    expect(policy.ver(con(RolUsuario.CAJA))).toBe(true);
    expect(policy.ver(con(RolUsuario.VENDEDOR))).toBe(false);
    expect(policy.ver(null)).toBe(false);
  });
});

describe('NotasEntradaService.findAll (filtros)', () => {
  const crear = () => {
    const repo = { find: vi.fn().mockResolvedValue([]) };
    const service = new NotasEntradaService(
      repo as unknown as Repository<NotaEntrada>,
      {} as ProductosService,
    );
    return { repo, service };
  };

  it('filtra por estado y forma de pago', async () => {
    const { repo, service } = crear();
    await service.findAll({ estado: EstadoNotaEntrada.PENDIENTE, formaPago: FormaPago.NOTA_CREDITO });
    expect(repo.find.mock.calls[0][0].where).toEqual({
      estado: 'pendiente',
      formaPago: 'nota_credito',
    });
  });

  it('busca por número de pedido solo con dígitos', async () => {
    const { repo, service } = crear();
    await service.findAll({ numeroPedido: ' 0112-69%' });
    const where = repo.find.mock.calls[0][0].where as { numeroPedido: { value: string } };
    expect(where.numeroPedido.value).toBe('%011269%');
  });

  it('sin filtros devuelve todo', async () => {
    const { repo, service } = crear();
    await service.findAll();
    expect(repo.find.mock.calls[0][0].where).toEqual({});
  });
});

describe('CreateNotaEntradaDto', () => {
  const base = {
    numeroPedido: '0112697063',
    lineas: [
      { productoId: '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60', cantidad: 630, precioUnitario: 74.48 },
    ],
    lugarEntrega: 'RECOGE SN GABRIEL/QUETZALTENAN',
    formaPago: 'abasto',
    banco: 'BI',
    cuenta: 'ABASTO CEMPRO 000-007927-7',
    autorizacion: '300072REQ0005371',
  };
  const errores = (datos: object) =>
    validate(plainToInstance(CreateNotaEntradaDto, datos)).then((e) => e.map((x) => x.property));

  it('acepta abasto y nota de crédito', async () => {
    expect(await errores(base)).toEqual([]);
    expect(await errores({ ...base, formaPago: 'nota_credito' })).toEqual([]);
  });

  it('rechaza otra forma de pago y exige la cuenta', async () => {
    expect(await errores({ ...base, formaPago: 'efectivo' })).toEqual(['formaPago']);
    const { cuenta: _sinCuenta, ...sinCuenta } = base;
    expect(await errores(sinCuenta)).toEqual(['cuenta']);
  });

  it('exige al menos una línea y valida cada una', async () => {
    expect(await errores({ ...base, lineas: [] })).toEqual(['lineas']);
    expect(
      await errores({ ...base, lineas: [{ productoId: 'x', cantidad: 0, precioUnitario: 1 }] }),
    ).toEqual(['lineas']);
  });
});
