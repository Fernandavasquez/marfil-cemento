import { BadRequestException, ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
import { ClientePolicy } from './cliente.policy.js';
import { ClientesService } from './clientes.service.js';
import { CreateClienteDto } from './dto/create-cliente.dto.js';
import type { Cliente } from './entities/cliente.entity.js';
import { nitValido, normalizarNit } from './nit.js';

describe('NIT', () => {
  it('normaliza guiones, espacios, minúsculas y C/F', () => {
    expect(normalizarNit(' 123456-7 ')).toBe('1234567');
    expect(normalizarNit('2345-k')).toBe('2345K');
    expect(normalizarNit('cf')).toBe('C/F');
    expect(normalizarNit('C.F.')).toBe('C/F');
  });

  it('no revisa el dígito verificador: cualquier número sirve', () => {
    expect(nitValido('12345678')).toBe(true);
    expect(nitValido('1234561')).toBe(true);
    expect(nitValido('2345K')).toBe(true);
  });

  it('acepta C/F y un CUI de 13 dígitos; rechaza letras y largos de más', () => {
    expect(nitValido('C/F')).toBe(true);
    expect(nitValido('1234567890101')).toBe(true);
    expect(nitValido('12A4')).toBe(false);
    expect(nitValido('K')).toBe(false);
    expect(nitValido('12345678901234')).toBe(false);
    expect(nitValido('')).toBe(false);
  });
});

describe('ClientesService', () => {
  const crear = (existente: Partial<Cliente> | null = null) => {
    const repo = {
      findOneBy: vi.fn().mockResolvedValue(existente),
      create: vi.fn((d: Partial<Cliente>) => d),
      merge: vi.fn((c: object, d: object) => Object.assign(c, d)),
      save: vi.fn((c: Cliente) => Promise.resolve({ ...c, id: 'nuevo' })),
    };
    return { repo, service: new ClientesService(repo as unknown as Repository<Cliente>) };
  };

  it('limpia los datos y guarda el NIT sin guion', async () => {
    const { service, repo } = crear();
    await service.create({ nombre: '  Juan   Pérez ', nit: '123456-0', telefono: ' 5555 1234 ', direccion: '' });
    expect(repo.save.mock.calls[0][0]).toMatchObject({
      nombre: 'Juan Pérez',
      nit: '1234560',
      telefono: '5555 1234',
      direccion: null,
    });
  });

  it('acepta cualquier número de NIT y rechaza letras', async () => {
    const { service, repo } = crear();
    await service.create({ nombre: 'Ana', nit: '12345678' });
    expect(repo.save.mock.calls[0][0]).toMatchObject({ nit: '12345678' });
    repo.save.mockClear();
    await expect(service.create({ nombre: 'Ana', nit: 'ABC123' })).rejects.toThrow(BadRequestException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('no deja repetir un NIT, pero sí varios C/F', async () => {
    const ocupado = crear({ id: 'c-1', nombre: 'Ferretería López', nit: '1234560' });
    await expect(ocupado.service.create({ nombre: 'Otro', nit: '1234560' })).rejects.toThrow(ConflictException);
    const cf = crear({ id: 'c-2', nombre: 'Cliente', nit: 'C/F' });
    await cf.service.create({ nombre: 'Otro cliente', nit: 'cf' });
    expect(cf.repo.findOneBy).not.toHaveBeenCalled();
    expect(cf.repo.save.mock.calls[0][0]).toMatchObject({ nit: 'C/F' });
  });
});

describe('CreateClienteDto', () => {
  const errores = (datos: object) =>
    validate(plainToInstance(CreateClienteDto, datos)).then((e) => e.map((x) => x.property));

  it('pide nombre y NIT; teléfono y dirección son opcionales', async () => {
    expect(await errores({ nombre: 'Ana', nit: 'C/F' })).toEqual([]);
    expect(await errores({ nombre: '', nit: '' })).toEqual(['nombre', 'nit']);
    expect(await errores({ nombre: 'Ana', nit: 'C/F', telefono: 'abc' })).toEqual(['telefono']);
  });
});

describe('ClientePolicy', () => {
  const policy = new ClientePolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;

  it('todos ven; el bodeguero no gestiona; solo admin elimina', () => {
    expect(policy.ver(con(RolUsuario.BODEGUERO))).toBe(true);
    expect(policy.gestionar(con(RolUsuario.BODEGUERO))).toBe(false);
    expect(policy.gestionar(con(RolUsuario.VENDEDOR))).toBe(true);
    expect(policy.gestionar(con(RolUsuario.CAJA))).toBe(true);
    expect(policy.eliminar(con(RolUsuario.CAJA))).toBe(false);
    expect(policy.eliminar(con(RolUsuario.ADMIN))).toBe(true);
    expect(policy.ver(null)).toBe(false);
  });
});
