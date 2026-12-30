import { ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { MovimientosBancoService } from './movimientos-banco.service.js';
import { TipoMovimientoBanco } from './entities/movimiento-banco.entity.js';
import { armarLibro, recortarLibro, saldoFinal, type FilaLibro } from './libro.js';
import { BancoPolicy } from './banco.policy.js';
import { BancosService } from './bancos.service.js';
import { CreateBancoDto } from './dto/create-banco.dto.js';
import type { Banco } from './entities/banco.entity.js';

describe('BancosService', () => {
  const crear = (existente: Partial<Banco> | null) => {
    const repo = {
      findOneBy: vi.fn().mockResolvedValue(existente),
      create: vi.fn((d: Partial<Banco>) => d),
      save: vi.fn((b: Banco) => Promise.resolve({ ...b, id: 'nuevo' })),
    };
    return { repo, service: new BancosService(repo as unknown as Repository<Banco>) };
  };

  it('limpia el nombre al crear', async () => {
    const { service, repo } = crear(null);
    await service.create({ nombre: '  Banco   Industrial ', cuenta: ' 012-345678-9 ' });
    expect(repo.save.mock.calls[0][0]).toMatchObject({ nombre: 'Banco Industrial', cuenta: '012-345678-9' });
  });

  it('no deja repetir un nombre aunque cambien mayúsculas', async () => {
    const { service, repo } = crear({ id: 'b-1', nombre: 'BI' });
    await expect(service.create({ nombre: 'bi', cuenta: '1' })).rejects.toThrow(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });
});

describe('armarLibro', () => {
  let hora = 0;
  const fila = (tipo: FilaLibro['tipo'], fecha: string, monto: number, extra: Partial<FilaLibro> = {}): FilaLibro => ({
    id: `m-${++hora}`, bancoId: 'b', tipo, fecha, creadoEn: new Date(hora * 1000), monto,
    documento: null, detalle: null, referencia: null, interes: null, usuario: null, anulado: false, motivoAnulacion: null, ...extra,
  });
  const resumen = (filas: FilaLibro[]) => armarLibro(filas).map((m) => [m.tipo, m.cambio, m.saldo]);

  it('lleva el saldo después de cada cambio, en centavos exactos', () => {
    expect(resumen([
      fila('saldo', '2026-12-01', 1000),
      fila('cobro', '2026-12-02', 0.1),
      fila('deposito', '2026-12-02', 0.2),
      fila('pedido', '2026-12-03', 1200.3),
      fila('retiro', '2026-12-04', 5),
    ])).toEqual([['saldo', null, 1000], ['cobro', 0.1, 1000.1], ['deposito', 0.2, 1000.3], ['pedido', -1200.3, -200], ['retiro', -5, -205]]);
  });

  it('sin saldo anotado no inventa uno', () => {
    const libro = armarLibro([fila('pedido', '2026-12-01', 50), fila('saldo', '2026-12-02', 300)]);
    expect(libro.map((m) => m.saldo)).toEqual([null, 300]);
    expect(saldoFinal([])).toBeNull();
  });

  it('un saldo nuevo corrige la diferencia y absorbe lo que se registre con fecha anterior', () => {
    const filas = [fila('saldo', '2026-12-01', 100), fila('saldo', '2026-12-10', 80)];
    expect(resumen(filas)[1]).toEqual(['saldo', -20, 80]);
    expect(resumen([...filas, fila('pedido', '2026-12-05', 15)])).toEqual([['saldo', null, 100], ['pedido', -15, 85], ['saldo', -5, 80]]);
  });

  it('los anulados se ven pero no cuentan', () => {
    expect(resumen([fila('saldo', '2026-12-01', 100), fila('cobro', '2026-12-02', 40, { anulado: true }), fila('saldo', '2026-12-03', 7, { anulado: true })]))
      .toEqual([['saldo', null, 100], ['cobro', 0, 100], ['saldo', 0, 100]]);
  });

  it('recorta por fechas sin perder el saldo anterior', () => {
    const libro = armarLibro([fila('saldo', '2026-11-30', 100), fila('deposito', '2026-12-05', 10), fila('retiro', '2027-01-02', 1)]);
    const r = recortarLibro(libro, '2026-12-01', '2026-12-31');
    expect([r.saldoAnterior, r.saldoFinal, r.movimientos.length]).toEqual([100, 110, 1]);
    expect(recortarLibro(libro, '2027-02-01').saldoFinal).toBe(109);
  });
});

describe('MovimientosBancoService', () => {
  const crear = (activo = true, cerrado = false) => {
    const bancos = { findOneBy: vi.fn().mockResolvedValue({ id: 'b', nombre: 'BI', activo }), manager: { query: vi.fn().mockResolvedValue(cerrado ? [1] : []) } };
    const movs = { create: vi.fn((d: object) => d), save: vi.fn((d: object) => Promise.resolve({ ...d, id: 'm' })), update: vi.fn().mockResolvedValue({ affected: 0 }), findOneBy: vi.fn().mockResolvedValue({ id: 'm', fecha: '2026-12-01' }) };
    return { movs, service: new MovimientosBancoService(bancos as unknown as Repository<Banco>, movs as never) };
  };
  const u = { id: 'u' } as Usuario;
  const dep = { tipo: TipoMovimientoBanco.DEPOSITO, fecha: '2026-12-01', monto: 5, concepto: ' Efectivo ' };

  it('guarda el depósito con su concepto', async () => {
    const { service, movs } = crear();
    await service.registrar('b', dep, u);
    expect(movs.save.mock.calls[0][0]).toMatchObject({ monto: 5, concepto: 'Efectivo', tipo: 'deposito' });
  });

  it('exige monto y concepto en depósitos y retiros; el saldo puede ser cero', async () => {
    const { service } = crear();
    await expect(service.registrar('b', { ...dep, monto: 0 }, u)).rejects.toThrow('mayor que cero');
    await expect(service.registrar('b', { ...dep, concepto: ' ' }, u)).rejects.toThrow('de qué es');
    await expect(service.registrar('b', { tipo: TipoMovimientoBanco.SALDO, fecha: '2026-12-01', monto: 0 }, u)).resolves.toBeTruthy();
  });

  it('no mueve un mes cerrado ni un banco desactivado, ni anula dos veces', async () => {
    await expect(crear(true, true).service.registrar('b', dep, u)).rejects.toThrow('cerrado');
    await expect(crear(false).service.registrar('b', dep, u)).rejects.toThrow('desactivado');
    await expect(crear().service.anular('b', 'm', 'error', u)).rejects.toThrow('ya estaba anulado');
  });
});

describe('CreateBancoDto', () => {
  const errores = (datos: object) =>
    validate(plainToInstance(CreateBancoDto, datos)).then((e) => e.map((x) => x.property));

  it('acepta nombre y cuenta', async () => {
    expect(await errores({ nombre: 'Banrural', cuenta: '3-099-12345-6' })).toEqual([]);
  });

  it('pide nombre y cuenta', async () => {
    expect(await errores({ nombre: 'BAM', cuenta: '' })).toEqual(['cuenta']);
    expect(await errores({ nombre: '', cuenta: '1' })).toEqual(['nombre']);
  });
});

describe('BancoPolicy', () => {
  const policy = new BancoPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;

  it('caja ve pero no modifica; vendedor y bodeguero no ven', () => {
    expect(policy.ver(con(RolUsuario.CAJA))).toBe(true);
    expect(policy.gestionar(con(RolUsuario.CAJA))).toBe(false);
    expect(policy.anularMovimiento(con(RolUsuario.SECRETARIA))).toBe(false);
    expect(policy.ver(con(RolUsuario.VENDEDOR))).toBe(false);
    expect(policy.ver(con(RolUsuario.BODEGUERO))).toBe(false);
  });

  it('solo el admin elimina', () => {
    expect(policy.gestionar(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.eliminar(con(RolUsuario.SECRETARIA))).toBe(false);
    expect(policy.eliminar(con(RolUsuario.ADMIN))).toBe(true);
  });
});
