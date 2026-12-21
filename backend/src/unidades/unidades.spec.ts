import { ConflictException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import type { Unidad } from './entities/unidad.entity.js';
import { UnidadPolicy } from './unidad.policy.js';
import { pluralDe, UNIDADES_INICIALES, UnidadesService } from './unidades.service.js';

describe('pluralDe', () => {
  it('arma el plural en español', () => {
    expect(pluralDe('Saco')).toBe('Sacos');
    expect(pluralDe('Unidad')).toBe('Unidades');
    expect(pluralDe('Lámina')).toBe('Láminas');
    expect(pluralDe('Lápiz')).toBe('Lápices');
    expect(pluralDe('Metro cúbico (m³)')).toBe('Metro cúbico (m³)');
  });
});

describe('UnidadesService', () => {
  const crear = (existente: Partial<Unidad> | null, cuantas = 5) => {
    const repo = {
      count: vi.fn().mockResolvedValue(cuantas),
      findOneBy: vi.fn().mockResolvedValue(existente),
      find: vi.fn().mockResolvedValue([]),
      create: vi.fn((d: Partial<Unidad>) => d),
      merge: vi.fn((u: Unidad, d: Partial<Unidad>) => Object.assign(u, d)),
      save: vi.fn((u: Unidad | Unidad[]) => Promise.resolve(Array.isArray(u) ? u : { ...u, id: 'nueva' })),
      query: vi.fn().mockResolvedValue([]),
    };
    return { repo, service: new UnidadesService(repo as unknown as Repository<Unidad>) };
  };

  it('no deja repetir un nombre aunque cambien mayúsculas', async () => {
    const { service, repo } = crear({ id: 'u-1', nombre: 'Saco' });
    await expect(service.create({ nombre: 'saco' })).rejects.toThrow(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('arma el plural si no se escribe', async () => {
    const { service, repo } = crear(null);
    repo.findOneBy.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'nueva', nombre: 'Varilla', plural: 'Varillas' });
    await service.create({ nombre: '  Varilla ' });
    expect(repo.save.mock.calls[0][0]).toMatchObject({ nombre: 'Varilla', plural: 'Varillas' });
  });

  it('al arrancar crea las iniciales (si no hay) y pasa la materia prima anterior a su unidad', async () => {
    const { service, repo } = crear(null, 0);
    await service.onApplicationBootstrap();
    expect((repo.save.mock.calls[0][0] as unknown as Unidad[]).map((u) => u.nombre)).toEqual(UNIDADES_INICIALES.map((u) => u.nombre));
    expect(repo.query).toHaveBeenCalledWith(expect.stringContaining('UPDATE productos SET unidad_id'), ['saco', 'Saco']);
    expect(repo.query).toHaveBeenCalledTimes(UNIDADES_INICIALES.length);
  });

  it('si ya hay unidades no crea otras', async () => {
    const { service, repo } = crear(null, 3);
    await service.onApplicationBootstrap();
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('al renombrar rehace el plural automático, pero no uno escrito a mano', async () => {
    const auto = crear({ id: 'u', nombre: 'Saco', plural: 'Sacos' });
    auto.repo.findOneBy.mockResolvedValueOnce({ id: 'u', nombre: 'Saco', plural: 'Sacos' }).mockResolvedValueOnce(null);
    await auto.service.update('u', { nombre: 'Bolsa' });
    expect(auto.repo.save.mock.calls[0][0]).toMatchObject({ nombre: 'Bolsa', plural: 'Bolsas' });

    const manual = crear({ id: 'u', nombre: 'Quintal 100 lb', plural: 'qq' });
    manual.repo.findOneBy.mockResolvedValueOnce({ id: 'u', nombre: 'Quintal', plural: 'qq' }).mockResolvedValueOnce(null);
    await manual.service.update('u', { nombre: 'Quintal 100 lb' });
    expect(manual.repo.save.mock.calls[0][0]).toMatchObject({ nombre: 'Quintal 100 lb', plural: 'qq' });
  });
});

describe('UnidadPolicy', () => {
  const policy = new UnidadPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;
  it('admin y secretaria gestionan; solo admin elimina', () => {
    expect(policy.gestionar(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.gestionar(con(RolUsuario.BODEGUERO))).toBe(false);
    expect(policy.eliminar(con(RolUsuario.ADMIN))).toBe(true);
    expect(policy.eliminar(con(RolUsuario.SECRETARIA))).toBe(false);
  });
});
