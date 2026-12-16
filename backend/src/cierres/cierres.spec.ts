import { nombreMes } from '../common/cierres.js';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { CierrePolicy } from './cierre.policy.js';
import { mesesAtras } from './cierres.service.js';

describe('cierre de mes', () => {
  it('nombra los meses en español', () => {
    expect(nombreMes('2026-11')).toBe('noviembre 2026');
    expect(nombreMes('2027-01')).toBe('enero 2027');
  });

  it('cuenta los meses hacia atrás cruzando el año', () => {
    expect(mesesAtras('2026-02', 4)).toEqual(['2026-02', '2026-01', '2025-12', '2025-11']);
  });

  it('solo el administrador cierra y reabre', () => {
    const p = new CierrePolicy();
    expect(p.gestionar({ rol: RolUsuario.ADMIN } as Usuario)).toBe(true);
    expect(p.gestionar({ rol: RolUsuario.CAJA } as Usuario)).toBe(false);
  });
});
