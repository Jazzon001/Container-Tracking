// Crea dist/container-tracking/browser/version.json después de compilar.
//
// Es el "número de versión" de cada despliegue: cambia en cada compilación. La aplicación lo
// consulta cada pocos segundos y, si es distinto al que tenía al abrir, avisa que hay una
// versión nueva y ofrece el botón Actualizar (ver actualizacion.service.ts).
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const carpeta = join('dist', 'container-tracking', 'browser');

if (!existsSync(carpeta)) {
  console.error(`No existe ${carpeta}: compila primero con "ng build".`);
  process.exit(1);
}

const commit = (process.env.VERCEL_GIT_COMMIT_SHA ?? 'local').slice(0, 7);
const version = `${commit}-${Date.now()}`;
writeFileSync(join(carpeta, 'version.json'), JSON.stringify({ version }) + '\n');
console.log(`Creado ${join(carpeta, 'version.json')} (${version})`);
