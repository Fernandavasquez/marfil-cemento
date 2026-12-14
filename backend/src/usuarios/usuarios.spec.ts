import type { PasswordHasher } from '@nestjs/authentication';
import type { ConfigService } from '@nestjs/config';
import type { Repository } from 'typeorm';
import { RolUsuario, type Usuario } from './entities/usuario.entity.js';
import { UsuariosService } from './usuarios.service.js';

describe('UsuariosService.remove', () => {
  const admin = { id: 'a', nombre: 'Admin', rol: RolUsuario.ADMIN, activo: true } as Usuario;
  const crear = (objetivo: Partial<Usuario>, { admins = 2, pedidos = 0 } = {}) => {
    const repo = {
      findOneBy: vi.fn().mockResolvedValue({ activo: true, nombre: 'Ana', ...objetivo }),
      countBy: vi.fn().mockResolvedValue(admins),
      query: vi.fn().mockResolvedValue([{ total: pedidos }]),
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    const service = new UsuariosService(
      repo as unknown as Repository<Usuario>,
      {} as PasswordHasher,
      {} as ConfigService,
    );
    return { repo, service };
  };

  it('elimina un usuario sin pedidos', async () => {
    const { repo, service } = crear({ id: 'v', rol: RolUsuario.VENDEDOR });
    await service.remove('v', admin);
    expect(repo.delete).toHaveBeenCalledWith({ id: 'v' });
  });

  it('no deja eliminarse a sí mismo', async () => {
    const { repo, service } = crear({ id: 'a', rol: RolUsuario.ADMIN });
    await expect(service.remove('a', admin)).rejects.toThrow(/tu propio usuario/);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('no elimina al último administrador activo', async () => {
    const { repo, service } = crear({ id: 'b', rol: RolUsuario.ADMIN }, { admins: 1 });
    await expect(service.remove('b', admin)).rejects.toThrow(/último administrador/);
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('si tiene pedidos, pide desactivarlo', async () => {
    const { repo, service } = crear({ id: 's', rol: RolUsuario.SECRETARIA }, { pedidos: 3 });
    await expect(service.remove('s', admin)).rejects.toThrow(/3 pedidos.*Desactívalo/);
    expect(repo.delete).not.toHaveBeenCalled();
  });
});

describe('UsuariosService.update (no quedarse sin acceso)', () => {
  const admin = { id: 'a', nombre: 'Admin', rol: RolUsuario.ADMIN, activo: true } as Usuario;
  const crear = (objetivo: Partial<Usuario>, admins = 1) => {
    const repo = {
      findOneBy: vi.fn().mockResolvedValue({ activo: true, nombre: 'Ana', email: 'ana@x.gt', ...objetivo }),
      countBy: vi.fn().mockResolvedValue(admins),
      merge: vi.fn((u: object, d: object) => Object.assign(u, d)),
      save: vi.fn(async (u: object) => u),
    };
    const service = new UsuariosService(
      repo as unknown as Repository<Usuario>,
      { hash: vi.fn(async () => 'hash') } as unknown as PasswordHasher,
      {} as ConfigService,
    );
    return { repo, service };
  };

  it('edita nombre, correo y rol de otro usuario', async () => {
    const { repo, service } = crear({ id: 'v', rol: RolUsuario.VENDEDOR });
    await service.update('v', { nombre: 'Ana López', email: ' ANA@Marfil.gt ', rol: RolUsuario.CAJA }, admin);
    expect(repo.save.mock.calls[0][0]).toMatchObject({ nombre: 'Ana López', email: 'ana@marfil.gt', rol: 'caja' });
  });

  it('no deja desactivarse ni cambiarse el rol a sí mismo', async () => {
    const { service } = crear({ id: 'a', rol: RolUsuario.ADMIN }, 2);
    await expect(service.update('a', { activo: false }, admin)).rejects.toThrow(/desactivar tu propio/);
    await expect(service.update('a', { rol: RolUsuario.CAJA }, admin)).rejects.toThrow(/tu propio rol/);
  });

  it('siempre queda un administrador activo', async () => {
    const { repo, service } = crear({ id: 'b', rol: RolUsuario.ADMIN }, 1);
    await expect(service.update('b', { rol: RolUsuario.VENDEDOR }, admin)).rejects.toThrow(/al menos un administrador/);
    await expect(service.update('b', { activo: false }, admin)).rejects.toThrow(/al menos un administrador/);
    expect(repo.save).not.toHaveBeenCalled();
  });
});
