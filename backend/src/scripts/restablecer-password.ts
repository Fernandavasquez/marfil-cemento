/**
 * Restablece la contraseña de un usuario desde la terminal, por si se olvidó.
 * La contraseña se escribe sin mostrarse y nunca pasa por la línea de comandos.
 *
 *   docker exec -it marfil-backend node dist/scripts/restablecer-password.js admin@marfil.local
 */
import { NestFactory } from '@nestjs/core';
import { PasswordHasher } from '@nestjs/authentication';
import { AppModule } from '../app.module.js';
import { UsuariosService } from '../usuarios/usuarios.service.js';

const MIN = 8;
const MAX = 128;

/** Lee una línea del teclado sin mostrar lo que se escribe. */
function preguntarOculto(pregunta: string): Promise<string> {
  const entrada = process.stdin;
  if (!entrada.isTTY) {
    throw new Error('Ejecuta el comando con "docker exec -it" para poder escribir la contraseña.');
  }
  process.stdout.write(pregunta);
  entrada.setRawMode(true);
  entrada.resume();
  entrada.setEncoding('utf8');
  return new Promise((resolve, reject) => {
    let texto = '';
    const alTeclear = (teclas: string) => {
      for (const c of teclas) {
        if (c === '\r' || c === '\n') {
          terminar();
          process.stdout.write('\n');
          resolve(texto);
          return;
        }
        if (c === '\u0003') {
          terminar();
          process.stdout.write('\n');
          reject(new Error('Cancelado.'));
          return;
        }
        if (c === '\u007f' || c === '\b') texto = texto.slice(0, -1);
        else if (c >= ' ') texto += c;
      }
    };
    const terminar = () => {
      entrada.off('data', alTeclear);
      entrada.setRawMode(false);
      entrada.pause();
    };
    entrada.on('data', alTeclear);
  });
}

async function main() {
  const email = process.argv[2];
  if (!email) {
    throw new Error('Indica el correo: node dist/scripts/restablecer-password.js usuario@correo');
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  try {
    const usuarios = app.get(UsuariosService);
    const usuario = await usuarios.findCredenciales(email);
    if (!usuario) throw new Error(`No existe un usuario con el correo ${email}.`);

    const nueva = await preguntarOculto(`Nueva contraseña para ${usuario.email}: `);
    if (nueva.length < MIN || nueva.length > MAX) {
      throw new Error(`La contraseña debe tener entre ${MIN} y ${MAX} caracteres.`);
    }
    const repetida = await preguntarOculto('Repítela: ');
    if (nueva !== repetida) throw new Error('Las contraseñas no coinciden. No se cambió nada.');

    await usuarios.actualizarHash(usuario.id, await app.get(PasswordHasher).hash(nueva));
    console.log(`Listo: la contraseña de ${usuario.email} quedó cambiada.`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
