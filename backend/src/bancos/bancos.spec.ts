import { ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import type { Repository } from 'typeorm';
import { RolUsuario, type Usuario } from '../usuarios/entities/usuario.entity.js';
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
    await service.create({ nombre: '  Banco   Industrial ', cantidad: 1500.5 });
    expect(repo.save.mock.calls[0][0]).toMatchObject({ nombre: 'Banco Industrial', cantidad: 1500.5 });
  });

  it('no deja repetir un nombre aunque cambien mayúsculas', async () => {
    const { service, repo } = crear({ id: 'b-1', nombre: 'BI' });
    await expect(service.create({ nombre: 'bi', cantidad: 0 })).rejects.toThrow(ConflictException);
    expect(repo.save).not.toHaveBeenCalled();
  });
});

describe('CreateBancoDto', () => {
  const errores = (datos: object) =>
    validate(plainToInstance(CreateBancoDto, datos)).then((e) => e.map((x) => x.property));

  it('acepta nombre y cantidad con centavos', async () => {
    expect(await errores({ nombre: 'Banrural', cantidad: 25000.75 })).toEqual([]);
  });

  it('rechaza cantidad negativa o con más de 2 decimales', async () => {
    expect(await errores({ nombre: 'BAM', cantidad: -1 })).toEqual(['cantidad']);
    expect(await errores({ nombre: 'BAM', cantidad: 1.234 })).toEqual(['cantidad']);
    expect(await errores({ nombre: '', cantidad: 1 })).toEqual(['nombre']);
  });
});

describe('BancoPolicy', () => {
  const policy = new BancoPolicy();
  const con = (rol: RolUsuario) => ({ rol }) as Usuario;

  it('caja ve pero no modifica; vendedor y bodeguero no ven', () => {
    expect(policy.ver(con(RolUsuario.CAJA))).toBe(true);
    expect(policy.gestionar(con(RolUsuario.CAJA))).toBe(false);
    expect(policy.ver(con(RolUsuario.VENDEDOR))).toBe(false);
    expect(policy.ver(con(RolUsuario.BODEGUERO))).toBe(false);
  });

  it('solo el admin elimina', () => {
    expect(policy.gestionar(con(RolUsuario.SECRETARIA))).toBe(true);
    expect(policy.eliminar(con(RolUsuario.SECRETARIA))).toBe(false);
    expect(policy.eliminar(con(RolUsuario.ADMIN))).toBe(true);
  });
});
