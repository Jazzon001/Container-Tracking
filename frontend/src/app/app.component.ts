import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { ActualizacionService } from './actualizacion.service';
import { AuthService } from './auth.service';
import { ConexionService } from './conexion.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (actualizacion.hayVersionNueva()) {
      <p class="aviso-version" role="status">
        Hay una versión nueva de la aplicación.
        <button type="button" (click)="actualizacion.recargar()">Actualizar</button>
      </p>
    }
    @if (!auth.autenticado() && !enLogin()) {
      <header class="barra">
        <span class="marca">Container Tracking</span>
        <a class="boton-sesion" routerLink="/login">Iniciar sesión</a>
      </header>
    }
    @if (auth.autenticado()) {
      <header class="barra">
        <span class="marca">Container Tracking</span>
        <nav aria-label="Principal">
          <a routerLink="/carros" routerLinkActive="activa">Carros</a>
          @if (auth.puede('cargar')) { <a routerLink="/carga" routerLinkActive="activa">Cargar</a> }
          @if (auth.puede('liberar')) { <a routerLink="/entrega" routerLinkActive="activa">Liberar</a> }
          @if (auth.puede('mantener')) { <a routerLink="/mantenimiento" routerLinkActive="activa">Mantenimiento</a> }
          <a routerLink="/historial" routerLinkActive="activa">Historial</a>
          @if (auth.puede('reportes')) { <a routerLink="/reporte" routerLinkActive="activa">Reporte</a> }
        </nav>
        <button type="button" class="secundario" (click)="salir()">Salir</button>
      </header>
    }
    @if (!conexion.enLinea()) {
      <p class="sin-conexion" role="status">
        Sin conexión: verás los últimos datos guardados y no podrás registrar operaciones hasta recuperarla.
      </p>
    }
    <main [class.ancho]="enInicio()"><router-outlet /></main>
  `,
  styles: `
    .barra {
      position: sticky; top: 0; z-index: 1;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.25rem 1rem;
      padding: 0.5rem 1rem;
      background: var(--color-superficie); border-bottom: 1px solid var(--color-borde);
    }
    .aviso-version {
      position: fixed; right: 0; bottom: 0; left: 0; z-index: 2;
      display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.75rem;
      margin: 0; padding: 0.5rem 1rem; font-weight: 600;
      color: var(--color-sobre-primario); background: var(--color-primario);
    }
    .aviso-version button { min-height: 2.25rem; color: var(--color-texto); background: var(--color-superficie); border: 1px solid var(--color-borde); }
    .marca { font-weight: 700; letter-spacing: 0.02em; }
    .boton-sesion {
      display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0 1rem;
      font-weight: 600; text-decoration: none;
      color: var(--color-sobre-primario); background: var(--color-primario);
      border-radius: var(--radio);
    }
    nav { display: flex; flex-wrap: wrap; gap: 0.25rem; }
    nav a {
      display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0 0.75rem;
      color: var(--color-texto); text-decoration: none; font-weight: 500;
      border-bottom: 3px solid transparent;
    }
    nav a.activa { border-bottom-color: var(--color-primario); font-weight: 700; }
    @media (max-width: 30rem) { nav { order: 3; width: 100%; } }
    main { max-width: 40rem; margin: 0 auto; padding: 1rem; }
    main.ancho { max-width: 68rem; }
    .sin-conexion {
      margin: 0; padding: 0.5rem 1rem; text-align: center; font-weight: 500;
      color: var(--en-mantenimiento-texto); background: var(--en-mantenimiento-fondo);
    }
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  protected readonly conexion = inject(ConexionService);
  protected readonly actualizacion = inject(ActualizacionService);
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((evento): evento is NavigationEnd => evento instanceof NavigationEnd),
      map((evento) => evento.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** En la pantalla de inicio de sesión no tiene sentido el botón «Iniciar sesión». */
  protected readonly enLogin = computed(() => this.url().startsWith('/login'));
  /** La pantalla pública de inicio usa más ancho que las de operación. */
  protected readonly enInicio = computed(() => this.url().split(/[?#]/)[0] === '/');

  constructor() {
    this.actualizacion.iniciar();
  }

  salir(): void {
    this.auth.logout();
    this.router.navigateByUrl('/login');
  }
}
