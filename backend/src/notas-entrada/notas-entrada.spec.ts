import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { NotaEntradaPolicy } from './nota-entrada.policy.js';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import type { ProductosService } from '../productos/productos.service.js';
import { CreateNotaEntradaDto } from './dto/create-nota-entrada.dto.js';
import { EstadoNotaEntrada, FormaPago, type NotaEntrada } from './entities/nota-entrada.entity.js';
import { calcularSubtotal, NotasEntradaService } from './notas-entrada.service.js';

describe('calcularSubtotal', () => {
  it('coincide con el pedido de Cementos Progreso', () => {
    expect(calcularSubtotal(630, 74.48)).toBe(46922.4);
  });

  it('redondea a centavos', () => {
    expect(calcularSubtotal(3, 0.3333)).toBe(1);
    expect(calcularSubtotal(7, 1.005)).toBe(7.04);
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
    productoId: '6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60',
    lugarEntrega: 'RECOGE SN GABRIEL/QUETZALTENAN',
    cantidad: 630,
    precioUnitario: 74.48,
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
});
