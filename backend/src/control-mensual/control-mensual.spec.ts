import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { calcularFila, finDeMes, restanteAnterior } from './calculo.js';
import { ControlMensualPolicy } from './control-mensual.policy.js';
import { ConsultaMesDto } from './dto/consulta-mes.dto.js';

describe('calcularFila (números de la hoja de noviembre 2026)', () => {
  it('Cemento: total, final, por sacar y pendiente', () => {
    expect(calcularFila({ inicial: 2247, compras: 36120, ventas: 36826, ajustes: 0 }, 42805, 6550)).toEqual({
      inicial: 2247,
      compras: 36120,
      total: 38367,
      ventas: 36826,
      ajustes: 0,
      final: 1541,
      facturado: 42805,
      porSacar: -5979,
      restanteAnterior: 6550,
      pendiente: 571,
    });
  });

  it('UGC y hierro 3/8" legítimo', () => {
    expect(calcularFila({ inicial: 722, compras: 6580, ventas: 6715, ajustes: 0 }, 7853, 1571)).toMatchObject({
      total: 7302,
      final: 587,
      porSacar: -1138,
      pendiente: 433,
    });
    expect(calcularFila({ inicial: 4550, compras: 4320, ventas: 7181, ajustes: 0 }, 9686, 10220)).toMatchObject({
      total: 8870,
      final: 1689,
      porSacar: -2505,
      pendiente: 7715,
    });
  });

  it('un ajuste del mes cambia el inventario final', () => {
    expect(calcularFila({ inicial: 10, compras: 5, ventas: 3, ajustes: -2 }, 0, 0).final).toBe(10);
  });
});

describe('restanteAnterior', () => {
  const historia = [
    { mes: '2026-10', ventas: 100, facturado: 80 },
    { mes: '2026-11', ventas: 36826, facturado: 42805 },
  ];

  it('arrastra desde el restante inicial fijado', () => {
    // Fijado para noviembre: es exactamente el restante de noviembre.
    expect(restanteAnterior('2026-11', historia, { mes: '2026-11', cantidad: 6550 })).toBe(6550);
    // Diciembre: 6550 + 36826 − 42805 = 571 (el pendiente de noviembre).
    expect(restanteAnterior('2026-12', historia, { mes: '2026-11', cantidad: 6550 })).toBe(571);
  });

  it('antes del mes fijado, o sin fijar, usa toda la historia', () => {
    expect(restanteAnterior('2026-11', historia, { mes: '2026-12', cantidad: 999 })).toBe(20);
    expect(restanteAnterior('2026-12', historia)).toBe(20 - 5979);
    expect(restanteAnterior('2026-10', historia)).toBe(0);
  });
});

describe('finDeMes', () => {
  it('sabe cuántos días tiene cada mes', () => {
    expect(finDeMes('2026-11')).toBe('2026-11-30');
    expect(finDeMes('2026-12')).toBe('2026-12-31');
    expect(finDeMes('2028-02')).toBe('2028-02-29');
  });
});

describe('ConsultaMesDto y política', () => {
  it('pide el mes como AAAA-MM', async () => {
    const errores = (mes: string) => validate(plainToInstance(ConsultaMesDto, { mes })).then((e) => e.length);
    expect(await errores('2026-11')).toBe(0);
    expect(await errores('2026-13')).toBe(1);
    expect(await errores('nov')).toBe(1);
  });

  it('todos ven; solo admin fija el restante inicial', () => {
    const p = new ControlMensualPolicy();
    expect(p.ver({ rol: RolUsuario.BODEGUERO } as Usuario)).toBe(true);
    expect(p.ver(null)).toBe(false);
    expect(p.configurar({ rol: RolUsuario.SECRETARIA } as Usuario)).toBe(false);
    expect(p.configurar({ rol: RolUsuario.ADMIN } as Usuario)).toBe(true);
  });
});
