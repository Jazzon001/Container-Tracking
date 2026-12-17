import { Component, InjectionToken, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, fromEvent, interval, map, of, switchMap } from 'rxjs';
import {
  Carro,
  ESTADOS,
  ETIQUETAS_ESTADO,
  ETIQUETAS_TIPO,
  EstadoCarro,
  TIPOS,
  TipoCarro,
} from './carro.model';
import { CarrosService } from './carros.service';
import { MayusculasDirective } from './mayusculas.directive';
import { hace } from './tiempo';

/**
 * Cada cuánto se consulta mientras la ventana está a la vista. Es corto a propósito (un carro
 * liberado debe verse casi al instante) y barato: si nada cambió, la API responde 304 sin datos.
 * Es un token para poder acortarlo en las pruebas.
 */
export const INTERVALO_PANEL_MS = new InjectionToken<number>('INTERVALO_PANEL_MS', {
  providedIn: 'root',
  factory: () => 3_000,
});

/** Cuántos números de carro se muestran a la vez: con más, la búsqueda sirve para acotar. */
export const LIMITE_FICHAS = 120;

/**
 * Pantalla pública de inicio (sin sesión, solo lectura): de un vistazo, cuántos carros hay en
 * cada estado de cada proceso, y al tocar un estado, sus números. Ver ADR 0010.
 */
@Component({
  selector: 'app-panel',
  imports: [MayusculasDirective],
  template: `
    <header class="portada">
      <div>
        <p class="sobretitulo">Container Tracking</p>
        <h1>Estado de los carros</h1>
      </div>
      <p class="vivo" role="status">
        <span class="punto" [class.apagado]="error()" aria-hidden="true"></span>
        @if (error()) {
          Sin conexión con el servidor
        } @else if (cargando()) {
          Cargando…
        } @else {
          En vivo · {{ horaActualizacion() }}
        }
        <button type="button" class="secundario" (click)="cargar()">Actualizar</button>
      </p>
    </header>

    <div class="procesos" role="group" aria-label="Proceso">
      @for (tipo of tipos; track tipo) {
        <button type="button" class="proceso" [attr.aria-pressed]="proceso() === tipo" (click)="elegirProceso(tipo)">
          <span class="nombre">{{ etiquetasTipo[tipo] }}</span>
          <span class="resumen"><strong>{{ totalesPorProceso()[tipo] }}</strong> carros</span>
        </button>
      }
    </div>

    @if (proceso(); as elegido) {
      <div class="estados" role="group" [attr.aria-label]="'Estado de ' + etiquetasTipo[elegido]">
        @for (estado of estados; track estado) {
          <button
            type="button"
            class="estado"
            [attr.data-estado]="estado"
            [attr.aria-pressed]="verEstado() === estado"
            (click)="elegirEstado(estado)"
          >
            <span class="etiqueta">{{ etiquetas[estado] }}</span>
            <span class="cantidad">{{ conteos()[estado] }}</span>
            <span class="pista" aria-hidden="true"><span class="relleno" [style.width.%]="porcentaje(estado)"></span></span>
            <span class="parte">{{ porcentaje(estado) }}% de {{ total() }}</span>
          </button>
        }
      </div>
    } @else {
      <p class="guia">Elige un proceso para ver sus carros.</p>
    }

    @if (proceso(); as elegido) {
      @if (verEstado(); as seleccionado) {
        <section class="lista" aria-label="Números de carro">
          <div class="encabezado">
            <h2>{{ etiquetas[seleccionado] }} · {{ etiquetasTipo[elegido] }}</h2>
            <input
              mayusculas
              type="search"
              name="buscar"
              aria-label="Buscar carro"
              placeholder="Buscar carro"
              autocomplete="off"
              #caja
              [value]="busqueda()"
              (input)="busqueda.set(caja.value)"
            />
          </div>
          <ul class="fichas" [attr.data-estado]="seleccionado">
            @for (carro of mostrados(); track carro.id) {
              <li class="ficha">
                <strong>{{ carro.numero }}</strong>
                <small>{{ hace(carro.estado_desde, ahora()) }}</small>
              </li>
            } @empty {
              <li class="vacio">{{ cargando() ? 'Cargando carros…' : 'No hay carros en este estado' }}</li>
            }
          </ul>
          @if (visibles().length > limite) {
            <p class="nota">Se muestran {{ limite }} de {{ visibles().length }}; escribe un número para acotar.</p>
          }
        </section>
      } @else {
        <p class="guia">Elige un estado para ver los números de carro.</p>
      }
    }
    @if (error()) { <p role="alert">{{ error() }}</p> }
  `,
  styles: `
    :host { display: block; }
    .portada {
      display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 1rem;
      margin-bottom: 1.25rem; padding: 1.5rem; border-radius: 1.25rem;
      background: linear-gradient(135deg, color-mix(in srgb, var(--color-primario) 20%, var(--color-superficie)), var(--color-superficie) 70%);
      border: 1px solid var(--color-borde);
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.06), 0 10px 28px rgb(0 0 0 / 0.08);
    }
    .sobretitulo { margin: 0 0 0.25rem; font-size: 0.8125rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--color-suave); }
    h1 { margin: 0; font-size: clamp(1.5rem, 4vw, 2.25rem); line-height: 1.1; letter-spacing: -0.02em; }
    .vivo { display: flex; align-items: center; gap: 0.625rem; margin: 0; font-weight: 500; color: var(--color-suave); }
    .punto { width: 0.625rem; height: 0.625rem; border-radius: 50%; background: var(--color-ok); box-shadow: 0 0 0 0 var(--color-ok); animation: pulso 2s infinite; }
    .punto.apagado { background: var(--color-error); animation: none; }
    @keyframes pulso { 70% { box-shadow: 0 0 0 0.5rem transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }
    @media (prefers-reduced-motion: reduce) { .punto { animation: none; } }

    .guia { margin: 0 0 1rem; padding: 1rem; text-align: center; color: var(--color-suave); }
    .procesos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; margin-bottom: 1rem; }
    .proceso {
      display: flex; flex-direction: column; align-items: flex-start; gap: 0.125rem; padding: 0.875rem 1rem;
      color: var(--color-texto); background: var(--color-superficie); border: 2px solid var(--color-borde);
      border-radius: 1rem; transition: border-color 0.15s, background 0.15s, transform 0.15s;
    }
    .proceso:hover { transform: translateY(-1px); filter: none; }
    .proceso[aria-pressed='true'] { color: var(--color-sobre-primario); background: var(--color-primario); border-color: var(--color-primario); }
    .nombre { font-size: 1.25rem; font-weight: 800; letter-spacing: -0.01em; }
    .resumen { font-size: 0.875rem; font-weight: 500; opacity: 0.85; }
    .resumen strong { font-size: 1rem; font-variant-numeric: tabular-nums; }

    .estados { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.75rem; margin-bottom: 1.25rem; }
    .estado {
      display: flex; flex-direction: column; align-items: flex-start; gap: 0.375rem; padding: 1rem;
      color: var(--color-texto); background: var(--color-superficie); border: 2px solid var(--color-borde);
      border-radius: 1rem; text-align: left; transition: border-color 0.15s, background 0.15s, transform 0.15s;
    }
    .estado:hover { transform: translateY(-1px); filter: none; }
    .estado[aria-pressed='true'] { border-color: var(--estado-texto); background: var(--estado-fondo); }
    .etiqueta { font-size: 0.875rem; font-weight: 600; color: var(--color-suave); }
    .estado[aria-pressed='true'] .etiqueta { color: var(--estado-texto); }
    .cantidad { font-size: clamp(2rem, 6vw, 3rem); font-weight: 800; line-height: 1; font-variant-numeric: tabular-nums; color: var(--estado-texto); }
    .pista { display: block; width: 100%; height: 0.375rem; overflow: hidden; border-radius: 999px; background: var(--color-borde); }
    .relleno { display: block; height: 100%; border-radius: 999px; background: var(--estado-texto); transition: width 0.4s; }
    .parte { font-size: 0.8125rem; color: var(--color-suave); }

    .lista { padding: 1.25rem; background: var(--color-superficie); border: 1px solid var(--color-borde); border-radius: 1.25rem; }
    .encabezado { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; margin-bottom: 1rem; }
    h2 { margin: 0; font-size: 1.125rem; }
    .encabezado input { width: min(100%, 16rem); margin: 0; }
    .fichas { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: 0.5rem; margin: 0; padding: 0; list-style: none; }
    .ficha { display: flex; flex-direction: column; padding: 0.5rem 0.75rem; border-radius: 0.75rem; background: var(--estado-fondo); color: var(--estado-texto); }
    .ficha strong { font-size: 1.0625rem; letter-spacing: 0.01em; }
    .ficha small { font-size: 0.75rem; opacity: 0.85; }
    .vacio { grid-column: 1 / -1; padding: 1.5rem 0; text-align: center; color: var(--color-suave); }
    .nota { margin: 0.75rem 0 0; font-size: 0.875rem; color: var(--color-suave); }

    @media (max-width: 36rem) {
      .procesos, .estados { grid-template-columns: 1fr; }
      .proceso, .estado { flex-direction: row; align-items: center; justify-content: space-between; }
      .estado { flex-wrap: wrap; }
      .pista { order: 5; }
    }
  `,
})
export class PanelComponent implements OnInit {
  private readonly carrosService = inject(CarrosService);
  private readonly recarga = new Subject<void>();

  readonly tipos = TIPOS;
  readonly estados = ESTADOS;
  readonly etiquetas = ETIQUETAS_ESTADO;
  readonly etiquetasTipo = ETIQUETAS_TIPO;
  readonly limite = LIMITE_FICHAS;
  readonly hace = hace;

  readonly carros = signal<Carro[]>([]);
  /** Nada elegido al abrir: primero el proceso, luego el estado, y al final la lista. */
  readonly proceso = signal<TipoCarro | null>(null);
  readonly verEstado = signal<EstadoCarro | null>(null);
  readonly busqueda = signal('');
  readonly cargando = signal(true);
  readonly error = signal('');
  /** Momento de la última consulta: de aquí sale el "hace cuánto" de cada carro. */
  readonly ahora = signal(Date.now());

  readonly horaActualizacion = computed(() =>
    new Date(this.ahora()).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }),
  );

  readonly totalesPorProceso = computed(() => {
    const total = Object.fromEntries(TIPOS.map((tipo) => [tipo, 0])) as Record<TipoCarro, number>;
    for (const carro of this.carros()) total[carro.tipo]++;
    return total;
  });

  private readonly delProceso = computed(() => this.carros().filter((carro) => carro.tipo === this.proceso()));

  readonly conteos = computed(() => {
    const total = Object.fromEntries(ESTADOS.map((estado) => [estado, 0])) as Record<EstadoCarro, number>;
    for (const carro of this.delProceso()) total[carro.estado]++;
    return total;
  });
  readonly total = computed(() => this.delProceso().length);

  readonly visibles = computed(() => {
    const estado = this.verEstado();
    if (estado === null) return [];
    const texto = this.busqueda().trim().toUpperCase();
    const lista = this.delProceso().filter(
      (carro) => carro.estado === estado && (!texto || carro.numero.toUpperCase().includes(texto)),
    );
    // Disponibles: por número, para ubicarlos rápido. Los demás: primero los que llevan más tiempo.
    return estado === 'disponible'
      ? [...lista].sort((a, b) => a.numero.localeCompare(b.numero, 'es', { numeric: true }))
      : [...lista].sort((a, b) => Date.parse(a.estado_desde) - Date.parse(b.estado_desde));
  });
  readonly mostrados = computed(() => this.visibles().slice(0, LIMITE_FICHAS));

  constructor() {
    // switchMap descarta una consulta lenta si ya salió otra más nueva. Un fallo no detiene las siguientes.
    this.recarga
      .pipe(
        switchMap(() =>
          this.carrosService.listarPublico().pipe(
            map((carros) => ({ carros })),
            catchError(() => of(null)),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((resultado) => {
        if (resultado) {
          this.carros.set(resultado.carros);
          this.ahora.set(Date.now());
          this.error.set('');
        } else {
          this.error.set('No se pudieron cargar los carros');
        }
        this.cargando.set(false);
      });

    // En segundo plano no se consulta: al volver a la ventana se actualiza en el acto (abajo).
    interval(inject(INTERVALO_PANEL_MS))
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (document.visibilityState !== 'hidden') this.cargar();
      });

    // Al volver a la ventana (por ejemplo, desde otra aplicación), se actualiza en el acto.
    fromEvent(document, 'visibilitychange')
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (document.visibilityState === 'visible') this.cargar();
      });
  }

  ngOnInit(): void {
    this.cargar();
  }

  /** Tocar el proceso elegido lo suelta; tocar otro cambia de proceso y vuelve a pedir el estado. */
  elegirProceso(tipo: TipoCarro): void {
    this.proceso.set(this.proceso() === tipo ? null : tipo);
    this.verEstado.set(null);
    this.busqueda.set('');
  }

  elegirEstado(estado: EstadoCarro): void {
    this.verEstado.set(this.verEstado() === estado ? null : estado);
    this.busqueda.set('');
  }

  cargar(): void {
    this.recarga.next();
  }

  /** Qué parte del proceso elegido está en ese estado, en porcentaje entero. */
  porcentaje(estado: EstadoCarro): number {
    const total = this.total();
    return total === 0 ? 0 : Math.round((this.conteos()[estado] / total) * 100);
  }
}
