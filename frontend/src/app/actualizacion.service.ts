import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { interval } from 'rxjs';

/** Cada cuánto se revisa si hay una versión nueva mientras la aplicación está a la vista. */
export const INTERVALO_REVISION_MS = 10_000;

/**
 * Detecta cuándo se publicó una versión nueva de la aplicación (en la web y en la PWA instalada).
 *
 * Cada compilación publica `/version.json` con un número distinto. Se guarda el que había al
 * abrir y se compara con el actual: cada 10 segundos y también en el instante en que la ventana
 * vuelve a estar a la vista (por ejemplo, al regresar del segundo plano). Si cambió, se levanta
 * `hayVersionNueva` y la pantalla ofrece el botón Actualizar.
 */
@Injectable({ providedIn: 'root' })
export class ActualizacionService {
  private readonly http = inject(HttpClient);
  private readonly documento = inject(DOCUMENT);
  private versionAlAbrir: string | null = null;
  private iniciado = false;

  private readonly _hayVersionNueva = signal(false);
  readonly hayVersionNueva = this._hayVersionNueva.asReadonly();

  /** Empieza a revisar. El servicio dura toda la sesión: no hace falta detenerlo. */
  iniciar(): void {
    if (this.iniciado) return;
    this.iniciado = true;
    this.revisar();
    interval(INTERVALO_REVISION_MS).subscribe(() => this.revisar());
    this.documento.addEventListener('visibilitychange', () => this.revisar());
  }

  /** Recarga la página para cargar la versión nueva. */
  recargar(): void {
    this.documento.location.reload();
  }

  private revisar(): void {
    // En segundo plano no se consulta: se hará apenas la ventana vuelva a estar a la vista.
    if (this._hayVersionNueva() || this.documento.visibilityState === 'hidden') return;
    this.http.get<{ version?: string }>('/version.json').subscribe({
      next: ({ version }) => {
        if (!version) return;
        if (this.versionAlAbrir === null) this.versionAlAbrir = version;
        else if (version !== this.versionAlAbrir) this._hayVersionNueva.set(true);
      },
      error: () => {
        // Sin conexión, o en desarrollo (no existe version.json): no hay nada que avisar.
      },
    });
  }
}
