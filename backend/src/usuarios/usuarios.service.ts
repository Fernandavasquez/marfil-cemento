import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { PasswordHasher } from '@nestjs/authentication';
import { QueryFailedError, Repository } from 'typeorm';
import { CreateUsuarioDto } from './dto/create-usuario.dto.js';
import { UpdateUsuarioDto } from './dto/update-usuario.dto.js';
import { RolUsuario, Usuario } from './entities/usuario.entity.js';

const PG_UNIQUE_VIOLATION = '23505';

@Injectable()
export class UsuariosService implements OnApplicationBootstrap {
  private readonly logger = new Logger(UsuariosService.name);

  constructor(
    @InjectRepository(Usuario)
    private readonly usuariosRepo: Repository<Usuario>,
    private readonly passwordHasher: PasswordHasher,
    private readonly config: ConfigService,
  ) {}

  /** Crea el primer administrador desde ADMIN_EMAIL / ADMIN_PASSWORD si no hay usuarios. */
  async onApplicationBootstrap() {
    const email = this.config.get<string>('ADMIN_EMAIL');
    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!email || !password) return;
    if ((await this.usuariosRepo.count()) > 0) return;

    await this.create({
      nombre: this.config.get<string>('ADMIN_NOMBRE', 'Administrador'),
      email,
      password,
      rol: RolUsuario.ADMIN,
    });
    this.logger.log(`Usuario administrador inicial creado: ${email}`);
  }

  async create(dto: CreateUsuarioDto): Promise<Usuario> {
    const { password, ...datos } = dto;
    const usuario = this.usuariosRepo.create({
      ...datos,
      email: normalizarEmail(dto.email),
      passwordHash: await this.passwordHasher.hash(password),
    });
    const guardado = await this.guardar(usuario);
    return this.findOne(guardado.id);
  }

  findAll(): Promise<Usuario[]> {
    return this.usuariosRepo.find({ order: { nombre: 'ASC' } });
  }

  findById(id: string): Promise<Usuario | null> {
    return this.usuariosRepo.findOneBy({ id });
  }

  async findOne(id: string): Promise<Usuario> {
    const usuario = await this.findById(id);
    if (!usuario) throw new NotFoundException(`Usuario ${id} no encontrado`);
    return usuario;
  }

  /**
   * Edita nombre, correo, rol, contraseña o estado. Con `actual` (quien edita) se evita
   * quedarse sin acceso: nadie se desactiva ni se quita el rol de admin a sí mismo, y
   * siempre queda al menos un administrador activo.
   */
  async update(id: string, dto: UpdateUsuarioDto, actual?: Usuario): Promise<Usuario> {
    const usuario = await this.findOne(id);
    const dejaDeSerAdmin =
      usuario.rol === RolUsuario.ADMIN &&
      usuario.activo &&
      ((dto.rol !== undefined && dto.rol !== RolUsuario.ADMIN) || dto.activo === false);
    if (actual && actual.id === id) {
      if (dto.activo === false) throw new BadRequestException('No puedes desactivar tu propio usuario');
      if (dto.rol !== undefined && dto.rol !== usuario.rol) {
        throw new BadRequestException('No puedes cambiar tu propio rol');
      }
    }
    if (dejaDeSerAdmin) {
      const admins = await this.usuariosRepo.countBy({ rol: RolUsuario.ADMIN, activo: true });
      if (admins <= 1) throw new ConflictException('Debe quedar al menos un administrador activo');
    }
    const { password, ...datos } = dto;
    this.usuariosRepo.merge(usuario, datos);
    if (dto.email) usuario.email = normalizarEmail(dto.email);
    if (password) usuario.passwordHash = await this.passwordHasher.hash(password);
    await this.guardar(usuario);
    return this.findOne(id);
  }

  /**
   * Elimina un usuario sin movimientos. No se puede eliminar uno mismo ni al último
   * administrador activo; si ya registró, liberó o facturó pedidos, hay que desactivarlo
   * para no perder quién hizo cada cosa.
   */
  async remove(id: string, actual: Usuario): Promise<void> {
    const usuario = await this.findOne(id);
    if (usuario.id === actual.id) {
      throw new BadRequestException('No puedes eliminar tu propio usuario');
    }
    if (usuario.rol === RolUsuario.ADMIN && usuario.activo) {
      const admins = await this.usuariosRepo.countBy({ rol: RolUsuario.ADMIN, activo: true });
      if (admins <= 1) throw new ConflictException('No se puede eliminar al último administrador');
    }
    const [{ total }] = (await this.usuariosRepo.query(
      `SELECT COUNT(*)::int AS total FROM notas_entrada
       WHERE registrado_por_id = $1 OR liberado_por_id = $1 OR facturado_por_id = $1`,
      [id],
    )) as { total: number }[];
    if (total > 0) {
      throw new ConflictException(
        `No se puede eliminar a ${usuario.nombre}: tiene ${total} pedido${total === 1 ? '' : 's'} registrados, liberados o facturados. Desactívalo en su lugar.`,
      );
    }
    try {
      await this.usuariosRepo.delete({ id });
    } catch (error) {
      // Salidas de bodega o movimientos de inventario hechos por este usuario.
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === '23503'
      ) {
        throw new ConflictException(
          `No se puede eliminar a ${usuario.nombre}: tiene salidas, facturas o movimientos de inventario registrados. Desactívalo en su lugar.`,
        );
      }
      throw error;
    }
  }

  /** El usuario con su hash, solo para verificar credenciales. */
  findCredenciales(email: string): Promise<Usuario | null> {
    return this.usuariosRepo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email: normalizarEmail(email) })
      .getOne();
  }

  async actualizarHash(id: string, passwordHash: string): Promise<void> {
    await this.usuariosRepo.update({ id }, { passwordHash });
  }

  private async guardar(usuario: Usuario): Promise<Usuario> {
    try {
      return await this.usuariosRepo.save(usuario);
    } catch (error) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === PG_UNIQUE_VIOLATION
      ) {
        throw new ConflictException(`Ya existe un usuario con el correo ${usuario.email}`);
      }
      throw error;
    }
  }
}

function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}
