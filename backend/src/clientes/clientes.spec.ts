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

  it('revisa el dígito verificador con módulo 11', () => {
    // 1·7+2·6+3·5+4·4+5·3+6·2 = 77 → 77 % 11 = 0 → (11-0) % 11 = 0
    expect(nitValido('1234560')).toBe(true);
    expect(nitValido('1234561')).toBe(false);
    // 1·4+2·3+3·2 = 16 → 16 % 11 = 5 → 11-5 = 6
    expect(nitValido('1236')).toBe(true);
    // 9·3+1·2 = 29 → 29 % 11 = 7 → 11-7 = 4
    expect(nitValido('914')).toBe(true);
    // 6·2 = 12 → 12 % 11 = 1 → 11-1 = 10, que se escribe K
    expect(nitValido('6K')).toBe(true);
    expect(nitValido('60')).toBe(false);
  });

  it('acepta C/F y un CUI de 13 dígitos; rechaza letras sueltas', () => {
    expect(nitValido('C/F')).toBe(true);
    expect(nitValido('1234567890101')).toBe(true);
    expect(nitValido('12A4')).toBe(false);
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

  it('rechaza un NIT con verificador incorrecto', async () => {
    const { service, repo } = crear();
    await expect(service.create({ nombre: 'Ana', nit: '123456-1' })).rejects.toThrow(BadRequestException);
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
