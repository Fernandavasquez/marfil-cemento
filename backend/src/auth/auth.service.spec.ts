import { UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, type TokenService } from '@nestjs/authentication';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import type { UsuariosService } from '../usuarios/usuarios.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService.login', () => {
  // Costo bajo para que los tests sean rápidos.
  const hasher = new PasswordHasher({ logN: 10 });
  let usuarios: { findCredenciales: ReturnType<typeof vi.fn>; actualizarHash: ReturnType<typeof vi.fn> };
  let tokens: { issue: ReturnType<typeof vi.fn> };
  let service: AuthService;
  let admin: Usuario;

  beforeEach(async () => {
    admin = {
      id: 'u-1',
      nombre: 'Admin',
      email: 'admin@marfil.local',
      passwordHash: await hasher.hash('correcta-123'),
      rol: RolUsuario.ADMIN,
      activo: true,
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    };
    usuarios = { findCredenciales: vi.fn(), actualizarHash: vi.fn() };
    tokens = { issue: vi.fn().mockResolvedValue({ accessToken: 'jwt', expiresIn: 3600 }) };
    service = new AuthService(
      usuarios as unknown as UsuariosService,
      hasher,
      tokens as unknown as TokenService,
    );
  });

  it('devuelve el token y el usuario sin el hash', async () => {
    usuarios.findCredenciales.mockResolvedValue(admin);
    const r = await service.login({ email: admin.email, password: 'correcta-123' });
    expect(r.accessToken).toBe('jwt');
    expect(r.expiresIn).toBe(3600);
    expect(r.usuario).not.toHaveProperty('passwordHash');
    expect(tokens.issue).toHaveBeenCalledWith('u-1', { method: 'password' });
  });

  it('rechaza una contraseña incorrecta', async () => {
    usuarios.findCredenciales.mockResolvedValue(admin);
    await expect(service.login({ email: admin.email, password: 'otra' })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(tokens.issue).not.toHaveBeenCalled();
  });

  it('responde igual a un correo que no existe', async () => {
    usuarios.findCredenciales.mockResolvedValue(null);
    await expect(service.login({ email: 'nadie@x.com', password: 'otra' })).rejects.toThrow(
      'Correo o contraseña incorrectos',
    );
  });

  it('rechaza a un usuario desactivado aunque la contraseña sea correcta', async () => {
    usuarios.findCredenciales.mockResolvedValue({ ...admin, activo: false });
    await expect(
      service.login({ email: admin.email, password: 'correcta-123' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});

describe('AuthService.cambiarPassword', () => {
  const hasher = new PasswordHasher({ logN: 10 });
  let usuarios: { findCredenciales: ReturnType<typeof vi.fn>; actualizarHash: ReturnType<typeof vi.fn> };
  let service: AuthService;
  let vendedor: Usuario;

  beforeEach(async () => {
    vendedor = {
      id: 'u-2',
      nombre: 'Vendedor',
      email: 'vendedor@marfil.local',
      passwordHash: await hasher.hash('actual-123'),
      rol: RolUsuario.VENDEDOR,
      activo: true,
      creadoEn: new Date(),
      actualizadoEn: new Date(),
    };
    usuarios = {
      findCredenciales: vi.fn().mockResolvedValue(vendedor),
      actualizarHash: vi.fn(),
    };
    service = new AuthService(
      usuarios as unknown as UsuariosService,
      hasher,
      {} as TokenService,
    );
  });

  it('guarda el hash de la nueva contraseña', async () => {
    await service.cambiarPassword(vendedor, {
      passwordActual: 'actual-123',
      passwordNueva: 'nueva-4567',
    });
    const [id, hash] = usuarios.actualizarHash.mock.calls[0] as [string, string];
    expect(id).toBe('u-2');
    expect(await hasher.verify('nueva-4567', hash)).toBe(true);
  });

  it('rechaza si la contraseña actual es incorrecta', async () => {
    await expect(
      service.cambiarPassword(vendedor, { passwordActual: 'otra', passwordNueva: 'nueva-4567' }),
    ).rejects.toThrow('La contraseña actual no es correcta');
    expect(usuarios.actualizarHash).not.toHaveBeenCalled();
  });

  it('rechaza si la nueva es igual a la actual', async () => {
    await expect(
      service.cambiarPassword(vendedor, {
        passwordActual: 'actual-123',
        passwordNueva: 'actual-123',
      }),
    ).rejects.toThrow('distinta');
  });
});
