import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { NotaEntradaPolicy } from './nota-entrada.policy.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import type { ProductosService } from '../productos/productos.service.js';
import type { BancosService } from '../bancos/bancos.service.js';
import type { InventarioService } from '../inventario/inventario.service.js';
import { LiberarNotaDto } from './dto/liberar-nota.dto.js';
import { CreateNotaEntradaDto } from './dto/create-nota-entrada.dto.js';
import { EstadoNotaEntrada, FormaPago, type NotaEntrada } from './entities/nota-entrada.entity.js';
import {
  calcularSubtotal,
  calcularTotal,
  hoyGuatemala,
  NotasEntradaService,
} from './notas-entrada.service.js';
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
    fechaPedido: '2026-12-01',
    lugarEntrega: 'RECOGE SN GABRIEL',
    formaPago: FormaPago.ABASTO,
    bancoId: 'banco-bi',
    cuenta: 'ABASTO CEMPRO',
    autorizacion: '300072',
  };

  const crear = () => {
    const manager = {} as { getRepository: () => unknown };
    const repo = {
      create: vi.fn((datos: object) => datos),
      save: vi.fn(async (nota: object) => ({ ...nota, id: 'n1' })),
      findOne: vi.fn(async () => ({ id: 'n1' })),
      manager: { transaction: vi.fn(async (fn: (m: unknown) => unknown) => fn(manager)) },
    };
    manager.getRepository = () => repo;
    const productos = {
      findOne: vi.fn(async (id: string) => [cemento, cal, arena].find((p) => p.id === id)!),
    };
    const bancos = {
      paraPedido: vi.fn(async () => ({ id: 'banco-bi', nombre: 'BI' })),
    };
    const service = new NotasEntradaService(
      repo as unknown as Repository<NotaEntrada>,
      productos as unknown as ProductosService,
      bancos as unknown as BancosService,
      {} as InventarioService,
    );
    return { repo, bancos, manager, service };
  };

  it('guarda el nombre del banco elegido', async () => {
    const { repo, bancos, manager, service } = crear();
    await service.create(
      { ...base, lineas: [{ productoId: 'a', cantidad: 630, precioUnitario: 74.48 }] },
      usuario,
    );
    expect(bancos.paraPedido).toHaveBeenCalledWith(manager, 'banco-bi');
    expect(repo.save.mock.calls[0][0]).toMatchObject({ banco: 'BI', bancoId: 'banco-bi' });
  });

  it('rechaza una fecha de pedido futura o imposible', async () => {
    const { repo, service } = crear();
    const lineas = [{ productoId: 'a', cantidad: 1, precioUnitario: 1 }];
    await expect(service.create({ ...base, fechaPedido: '2999-01-01', lineas }, usuario)).rejects.toThrow(/futura/);
    await expect(service.create({ ...base, fechaPedido: '2026-02-30', lineas }, usuario)).rejects.toThrow(/no es válida/);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('si el banco está desactivado, no guarda el pedido', async () => {
    const { repo, bancos, service } = crear();
    bancos.paraPedido.mockRejectedValueOnce(new Error('El banco BI está desactivado'));
    await expect(
      service.create(
        { ...base, lineas: [{ productoId: 'a', cantidad: 1, precioUnitario: 1 }] },
        usuario,
      ),
    ).rejects.toThrow(/desactivado/);
    expect(repo.save).not.toHaveBeenCalled();
  });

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
      {} as BancosService,
      {} as InventarioService,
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

  it('filtra por facturados y sin facturar', async () => {
    const { repo, service } = crear();
    await service.findAll({ facturado: 'si' });
    await service.findAll({ facturado: 'no' });
    const [si, no] = repo.find.mock.calls.map((c) => c[0].where.facturadoEn);
    expect(si._type).toBe('not');
    expect(no._type).toBe('isNull');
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
    fechaPedido: '2026-12-01',
    lugarEntrega: 'RECOGE SN GABRIEL/QUETZALTENAN',
    formaPago: 'abasto',
    bancoId: '0d6f2c1e-4b8a-4c3d-9e7f-2a1b3c4d5e6f',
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

describe('hoyGuatemala', () => {
  it('usa la hora de Guatemala (UTC-6)', () => {
    // 3:00 UTC del 15 todavía es el 14 en Guatemala.
    expect(hoyGuatemala(new Date('2026-12-15T03:00:00Z'))).toBe('2026-12-14');
    expect(hoyGuatemala(new Date('2026-12-15T07:00:00Z'))).toBe('2026-12-15');
  });
});

describe('NotasEntradaService.facturar', () => {
  const usuario = { id: 'u' } as Usuario;
  const datos = { numeroFactura: ' A1B2-123456 ', fechaFactura: '2026-12-01' };
  const crear = (estado: EstadoNotaEntrada, afectadas = 1) => {
    const repo = {
      findOne: vi.fn().mockResolvedValue({ id: 'n1', numeroPedido: '0112697063', estado }),
      update: vi.fn().mockResolvedValue({ affected: afectadas }),
    };
    const service = new NotasEntradaService(
      repo as unknown as Repository<NotaEntrada>,
      {} as ProductosService,
      {} as BancosService,
      {} as InventarioService,
    );
    return { repo, service };
  };

  it('guarda la factura solo si está liberado y sin facturar', async () => {
    const { repo, service } = crear(EstadoNotaEntrada.LIBERADO);
    await service.facturar('n1', datos, usuario);
    const [where, cambios] = repo.update.mock.calls[0];
    expect(where.estado).toBe('liberado');
    expect(where.facturadoEn).toBeDefined();
    expect(cambios).toMatchObject({
      facturaNumero: 'A1B2-123456',
      facturaSap: null,
      facturaFecha: '2026-12-01',
      facturaObservaciones: null,
      facturadoPor: { id: 'u' },
    });
  });

  it('guarda el número SAP sin espacios de más y lo borra al quitar la factura', async () => {
    const { repo, service } = crear(EstadoNotaEntrada.LIBERADO);
    await service.facturar('n1', { ...datos, numeroSap: ' 5100123456 ' }, usuario);
    expect(repo.update.mock.calls[0][1]).toMatchObject({ facturaSap: '5100123456' });
    await service.deshacerFactura('n1');
    expect(repo.update.mock.calls[1][1]).toMatchObject({ facturaNumero: null, facturaSap: null });
  });

  it('no factura un pedido pendiente', async () => {
    const { repo, service } = crear(EstadoNotaEntrada.PENDIENTE);
    await expect(service.facturar('n1', datos, usuario)).rejects.toThrow(/libéralo/);
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('avisa si otra persona ya lo facturó', async () => {
    const { service } = crear(EstadoNotaEntrada.LIBERADO, 0);
    await expect(service.facturar('n1', datos, usuario)).rejects.toThrow(/ya está facturado/);
  });

  it('rechaza fechas imposibles o futuras', async () => {
    const { service } = crear(EstadoNotaEntrada.LIBERADO);
    await expect(service.facturar('n1', { ...datos, fechaFactura: '2026-02-30' }, usuario)).rejects.toThrow(/no es válida/);
    await expect(service.facturar('n1', { ...datos, fechaFactura: '2999-01-01' }, usuario)).rejects.toThrow(/futura/);
  });
});

describe('NotasEntradaService: pago de abasto', () => {
  const usuario = { id: 'u' } as Usuario;
  const pago = { fecha: '2026-12-10', bancoId: 'b' };
  const facturada = { id: 'n1', numeroPedido: '0112', formaPago: FormaPago.ABASTO, facturadoEn: new Date(), facturaFecha: '2026-12-05', pagadoEn: null, pagoFecha: null };
  const crear = (cambios: object = {}, cerrado = false) => {
    const nota = { ...facturada, ...cambios };
    const manager = { findOne: vi.fn().mockResolvedValue(nota), update: vi.fn(), query: vi.fn().mockResolvedValue(cerrado ? [1] : []) };
    const repo = { findOne: vi.fn().mockResolvedValue(nota), update: vi.fn(), manager: { transaction: (fn: (m: unknown) => unknown) => fn(manager) } };
    const bancos = { paraPedido: vi.fn() };
    return { manager, repo, bancos, service: new NotasEntradaService(repo as unknown as Repository<NotaEntrada>, {} as ProductosService, bancos as unknown as BancosService, {} as InventarioService) };
  };

  it('guarda el pago con su banco e interés', async () => {
    const { service, manager, bancos } = crear();
    await service.pagar('n1', { ...pago, interes: 12.5 }, usuario);
    expect(bancos.paraPedido).toHaveBeenCalledWith(manager, 'b');
    expect(manager.update.mock.calls[0][2]).toMatchObject({ pagoFecha: '2026-12-10', pagoBancoId: 'b', pagoInteres: 12.5, pagadoPor: { id: 'u' } });
  });

  it('solo paga abastos facturados, una vez, no antes de la factura ni en un mes cerrado', async () => {
    const intento = (cambios: object, dto = pago, cerrado = false) => crear(cambios, cerrado).service.pagar('n1', dto, usuario);
    await expect(intento({ formaPago: FormaPago.NOTA_CREDITO })).rejects.toThrow(/no es por abasto/);
    await expect(intento({ facturadoEn: null })).rejects.toThrow(/aún no tiene factura/);
    await expect(intento({ pagadoEn: new Date() })).rejects.toThrow(/ya está pagado/);
    await expect(intento({}, { ...pago, fecha: '2026-12-04' })).rejects.toThrow(/anterior/);
    await expect(intento({}, pago, true)).rejects.toThrow(/cerrado/);
  });

  it('pagado no deja quitar la factura ni cambiar los días; al quitar el pago queda pendiente', async () => {
    const { service, manager, repo } = crear({ pagadoEn: new Date(), pagoFecha: '2026-12-10' });
    await expect(service.deshacerFactura('n1')).rejects.toThrow(/quita primero el pago/);
    expect(repo.update).not.toHaveBeenCalled();
    await expect(service.cambiarDiasGracia('n1', 45)).rejects.toThrow(/ya está pagado/);
    await service.anularPago('n1', 'error');
    expect(manager.update.mock.calls[0][2]).toMatchObject({ pagadoEn: null, pagoBancoId: null });
    await expect(crear().service.anularPago('n1', 'error')).rejects.toThrow(/no está pagado/);
  });
});

describe('NotaEntradaPolicy (facturación)', () => {
  const policy = new NotaEntradaPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;

  it('secretaria y admin facturan; solo admin deshace', () => {
    expect(policy.facturar(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.facturar(con(RolUsuario.CAJA))).toBe(false);
    expect(policy.deshacerFactura(con(RolUsuario.SECRETARIA))).toBe(false);
    expect(policy.deshacerFactura(con(RolUsuario.ADMIN))).toBe(true);
  });
});

describe('LiberarNotaDto', () => {
  const datos = { piloto: ' Juan   Pérez ', placa: ' c-123bxy ', destino: ' Bodega central ' };
  const revisar = async (d: object) => {
    const dto = plainToInstance(LiberarNotaDto, d);
    return { dto, errores: (await validate(dto)).map((e) => e.property) };
  };

  it('limpia espacios y guarda la placa en mayúsculas', async () => {
    const { dto, errores } = await revisar(datos);
    expect(errores).toEqual([]);
    expect(dto).toEqual({ piloto: 'Juan Pérez', placa: 'C-123BXY', destino: 'Bodega central' });
  });

  it('exige piloto, placa y destino', async () => {
    expect((await revisar({})).errores).toEqual(['piloto', 'placa', 'destino']);
    expect((await revisar({ ...datos, placa: '   ' })).errores).toEqual(['placa']);
  });
});

describe('NotasEntradaService.liberar (suma a la existencia)', () => {
  const usuario = { id: 'u' } as Usuario;
  const recogida = { piloto: 'Juan Pérez', placa: 'C-123BXY', destino: 'Bodega central' };
  const crear = (estado: EstadoNotaEntrada) => {
    const manager = {
      findOne: vi.fn(async () => ({ id: 'n1', numeroPedido: '0112697063', estado })),
      update: vi.fn(async (..._args: unknown[]) => ({ affected: 1 })),
      find: vi.fn(async () => [
        { producto: { id: 'a' }, cantidad: 630 },
        { producto: { id: 'b' }, cantidad: 35 },
      ]),
    };
    const repo = {
      findOne: vi.fn(async () => ({ id: 'n1' })),
      manager: { transaction: vi.fn(async (fn: (m: unknown) => unknown) => fn(manager)) },
    };
    const inventario = { mover: vi.fn(async (..._args: unknown[]) => ({})) };
    const service = new NotasEntradaService(
      repo as unknown as Repository<NotaEntrada>,
      {} as ProductosService,
      {} as BancosService,
      inventario as unknown as InventarioService,
    );
    return { manager, inventario, service };
  };

  it('marca liberado y anota una compra por cada materia prima', async () => {
    const { manager, inventario, service } = crear(EstadoNotaEntrada.PENDIENTE);
    await service.liberar('n1', recogida, usuario);
    expect(manager.update.mock.calls[0][2]).toMatchObject({ estado: 'liberado', ...recogida });
    expect(inventario.mover).toHaveBeenCalledTimes(2);
    expect(inventario.mover.mock.calls[0][1]).toMatchObject({ productoId: 'a', cantidad: 630, tipo: 'compra', notaId: 'n1' });
    expect(inventario.mover.mock.calls[1][1]).toMatchObject({ productoId: 'b', cantidad: 35 });
  });

  it('no suma dos veces si el pedido ya estaba liberado', async () => {
    const { manager, inventario, service } = crear(EstadoNotaEntrada.LIBERADO);
    await expect(service.liberar('n1', recogida, usuario)).rejects.toThrow(/ya fue liberado/);
    expect(manager.update).not.toHaveBeenCalled();
    expect(inventario.mover).not.toHaveBeenCalled();
  });
});
