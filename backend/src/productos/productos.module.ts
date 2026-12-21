import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CategoriasModule } from '../categorias/categorias.module.js';
import { UnidadesModule } from '../unidades/unidades.module.js';
import { Producto } from './entities/producto.entity.js';
import { ProductoPolicy } from './producto.policy.js';
import { ProductosController } from './productos.controller.js';
import { ProductosService } from './productos.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Producto]), CategoriasModule, UnidadesModule],
  controllers: [ProductosController],
  providers: [ProductosService, ProductoPolicy],
  exports: [ProductosService],
})
export class ProductosModule {}
