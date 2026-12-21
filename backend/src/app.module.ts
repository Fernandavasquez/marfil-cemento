import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthenticationModule, type Duration } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { CategoriasModule } from './categorias/categorias.module.js';
import { UnidadesModule } from './unidades/unidades.module.js';
import { BancosModule } from './bancos/bancos.module.js';
import { ClientesModule } from './clientes/clientes.module.js';
import { InventarioModule } from './inventario/inventario.module.js';
import { SalidasModule } from './salidas/salidas.module.js';
import { FacturasModule } from './facturas/facturas.module.js';
import { CobrosModule } from './cobros/cobros.module.js';
import { BitacoraModule } from './bitacora/bitacora.module.js';
import { CierresModule } from './cierres/cierres.module.js';
import { ControlMensualModule } from './control-mensual/control-mensual.module.js';
import { NotasEntradaModule } from './notas-entrada/notas-entrada.module.js';
import { ProductosModule } from './productos/productos.module.js';
import { UsuariosModule } from './usuarios/usuarios.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get<string>('DB_HOST', 'localhost'),
        port: Number(config.get<string>('DB_PORT', '5432')),
        username: config.get<string>('DB_USER', 'marfil'),
        password: config.get<string>('DB_PASSWORD', 'marfil'),
        database: config.get<string>('DB_NAME', 'marfil_cemento'),
        autoLoadEntities: true,
        // Solo para desarrollo: crea/actualiza las tablas a partir de las entidades.
        synchronize: config.get<string>('DB_SYNC', 'false') === 'true',
      }),
    }),
    // Autenticación primero: su guard global identifica al usuario que luego
    // revisa el guard de autorización. Toda ruta exige sesión salvo @Public().
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        accessToken: {
          key: config.getOrThrow<string>('JWT_SECRET'),
          ttl: config.get<Duration>('JWT_TTL', '8h'),
        },
        // Sin refresh tokens: al expirar el token se vuelve a iniciar sesión.
        refreshToken: false,
      }),
    }),
    AuthorizationModule.forRoot(),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    UsuariosModule,
    AuthModule,
    CategoriasModule,
    UnidadesModule,
    BancosModule,
    ClientesModule,
    ProductosModule,
    NotasEntradaModule,
    InventarioModule,
    SalidasModule,
    FacturasModule,
    CobrosModule,
    BitacoraModule,
    CierresModule,
    ControlMensualModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
