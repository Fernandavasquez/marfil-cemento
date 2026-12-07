import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  it('devuelve el estado del servicio', () => {
    expect(appController.getEstado()).toEqual({
      estado: 'ok',
      servicio: 'marfil-cemento-api',
    });
  });
});
