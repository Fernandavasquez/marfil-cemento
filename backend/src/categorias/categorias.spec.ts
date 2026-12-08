import { ConflictException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { CategoriaPolicy } from './categoria.policy.js';
import { CategoriasService, limpiarNombre } from './categorias.service.js';
import type { Categoria } from './entities/categoria.entity.js';

describe('limpiarNombre', () => {
  it('quita espacios de más', () => {
    expect(limpiarNombre('  Arena   fina ')).toBe('Arena fina');
  });
});

describe('CategoriasService', () => {
  const crear = (existente: Partial<Categoria> | null) => {
    const repo = {
      findOneBy: vi.fn().mockResolvedValue(existente),
      find: vi.fn(),
      create: vi.fn((d: Partial<Categoria>) => d),
      save: vi.fn((c: Categoria) => Promise.resolve({ ...c, id: 'nueva' })),
      query: vi.fn().mockResolvedValue([]),
    };
    return { repo, service: new CategoriasService(repo as unknown as Repository<Categoria>) };
  };

  it('no deja repetir un nombre aunque cambien mayúsculas', async () => {
    const { service, repo } = crear({ id: 'c-1', nombre: 'Cemento' });
    await expect(service.create({ nombre: 'cemento' })).rejects.toThrow(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('cuenta la materia prima de cada categoría', async () => {
    const { service, repo } = crear(null);
    repo.find.mockResolvedValue([
      { id: 'a', nombre: 'Arena' },
      { id: 'b', nombre: 'Block' },
    ]);
    repo.query.mockResolvedValue([{ id: 'a', total: 3 }]);
    const lista = await service.findAll();
    expect(lista.map((c) => c.totalProductos)).toEqual([3, 0]);
  });

  it('no asigna una categoría desactivada', async () => {
    const { service } = crear({ id: 'c-1', nombre: 'Cal', activo: false });
    await expect(service.findActiva('c-1')).rejects.toThrow('desactivada');
  });
});

describe('CategoriaPolicy', () => {
  const policy = new CategoriaPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;

  it('admin y secretaria gestionan; solo admin elimina', () => {
    expect(policy.gestionar(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.gestionar(con(RolUsuario.CAJA))).toBe(false);
    expect(policy.eliminar(con(RolUsuario.ADMIN))).toBe(true);
    expect(policy.eliminar(con(RolUsuario.SECRETARIA))).toBe(false);
  });
});
