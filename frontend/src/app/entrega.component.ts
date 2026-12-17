import { Component, ElementRef, OnInit, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { mensajeDeApi } from './api-error';
import { tap } from 'rxjs';
import { Carro, CarroLiberado, ETIQUETAS_TIPO, TIPOS, TipoCarro } from './carro.model';
import { CarroNoExiste, CarrosService } from './carros.service';
import { Operacion } from './operacion';
import { hace } from './tiempo';
import { MayusculasDirective } from './mayusculas.directive';

/** Cuántos carros se muestran a la vez: con más, la búsqueda sirve para acotar. */
export const LIMITE_LISTA = 50;

/** "Carro P1A liberado: ..." o, si se liberó con su otro lado, "Carros P1A y P1B liberados: ...". */
function mensajeLiberado(carro: CarroLiberado, accion: 'liberado' | 'registrado'): string {
  const destino = `disponible${carro.pareja ? 's' : ''} para ${ETIQUETAS_TIPO[carro.tipo]}`;
  return carro.pareja
    ? `Carros ${carro.numero} y ${carro.pareja.numero} ${accion}s: ya están ${destino}`
    : `Carro ${carro.numero} ${accion}: ya está ${destino}`;
}

@Component({
  selector: 'app-entrega',
  imports: [ReactiveFormsModule, MayusculasDirective],
  template: `
    <h1>Liberar carro</h1>
    <p class="ayuda">
      Escanea o escribe el número del carro que regresa vacío. Si el carro aún no está en el sistema,
      se te ofrece registrarlo.
    </p>

    <form (submit)="enviar($event)">
      <label>
        Número de carro
        <input
          mayusculas
          #carro
          name="carro"
          autocomplete="off"
          autocapitalize="characters"
          [formControl]="codigo"
        />
      </label>
      <button type="submit" [disabled]="operacion.enviando()">Liberar carro</button>

      @if (operacion.mensaje()) { <p role="status">{{ operacion.mensaje() }}</p> }
      @if (operacion.error()) { <p role="alert">{{ operacion.error() }}</p> }
    </form>

    @if (porRegistrar(); as numero) {
      <div class="registro" role="group" aria-label="Registrar carro nuevo">
        <p class="detalle">El carro {{ numero }} no está en el sistema. Se registrará como disponible.</p>
        @if (pideProceso()) {
          <p class="detalle">No está en el catálogo de NOW: indica de qué proceso es.</p>
          <label>
            Proceso del carro
            <select name="proceso" #proceso (change)="tipoElegido.set(proceso.value)">
              <option value="">Elige un proceso</option>
              @for (tipo of tipos; track tipo) { <option [value]="tipo">{{ etiquetas[tipo] }}</option> }
            </select>
          </label>
        }
        <div class="confirmar">
          <span>¿Registrar {{ numero }}?</span>
          <button type="button" [disabled]="registro.enviando() || (pideProceso() && !tipoElegido())" (click)="registrar(numero)">Sí, registrar</button>
          <button type="button" class="secundario" (click)="porRegistrar.set(null)">Cancelar</button>
        </div>
        @if (registro.error()) { <p role="alert">{{ registro.error() }}</p> }
      </div>
    }
    @if (registro.mensaje()) { <p role="status">{{ registro.mensaje() }}</p> }

    <section class="por-carro" aria-labelledby="titulo-por-carro">
      <h2 id="titulo-por-carro">Liberar por carro</h2>
      <p class="ayuda">
        ¿No tienes el número a la mano? Busca el carro en la lista de los que están en tránsito y pulsa Liberar.
      </p>

      <label>
        Buscar carro
        <input
          mayusculas
          type="search"
          name="buscar"
          autocomplete="off"
          autocapitalize="characters"
          #caja
          [value]="busqueda()"
          (input)="busqueda.set(caja.value)"
        />
      </label>

      @if (liberacion.mensaje()) { <p role="status">{{ liberacion.mensaje() }}</p> }
      @if (liberacion.error()) { <p role="alert">{{ liberacion.error() }}</p> }
      @if (errorLista()) { <p role="alert">{{ errorLista() }}</p> }

      @if (cargando()) {
        <p class="vacio">Cargando carros en tránsito…</p>
      } @else {
        <p class="detalle">
          {{ visibles().length }} de {{ enTransito().length }} carros en tránsito
          <button type="button" class="secundario" (click)="cargarLista()">Actualizar</button>
        </p>
        @if (visibles().length > limite) {
          <p class="detalle">Se muestran los primeros {{ limite }}; escribe el número del carro para acotar.</p>
        }
        <ul>
          @for (carro of mostrados(); track carro.id) {
            <li class="carro">
              <div>
                <strong>{{ carro.numero }}</strong>
                @if (carro.contenedor_elemento) { <small>Contenedor {{ carro.contenedor_elemento }}</small> }
                <small>En tránsito {{ hace(carro.estado_desde, ahora()) }}</small>
              </div>
              @if (confirmando() === carro.id) {
                <div class="confirmar">
                  <span>¿Liberar {{ carro.numero }}?</span>
                  <button type="button" [disabled]="liberacion.enviando()" (click)="liberar(carro)">Sí, liberar</button>
                  <button type="button" class="secundario" (click)="confirmando.set(null)">Cancelar</button>
                </div>
              } @else {
                <button type="button" [attr.aria-label]="'Liberar ' + carro.numero" (click)="confirmando.set(carro.id)">Liberar</button>
              }
            </li>
          } @empty {
            <li class="vacio">No hay carros en tránsito para mostrar</li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .ayuda { margin: 0 0 1rem; color: var(--color-suave); }
    .por-carro { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid var(--color-borde); }
    h2 { margin: 0 0 0.5rem; font-size: 1.125rem; }
    .detalle { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; margin: 0 0 0.5rem; color: var(--color-suave); }
    ul { margin: 0.5rem 0 0; padding: 0; list-style: none; }
    .carro {
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem;
      padding: 0.75rem 1rem; margin-bottom: 0.5rem;
      background: var(--color-superficie); border: 1px solid var(--color-borde); border-radius: var(--radio);
    }
    .carro small { display: block; color: var(--color-suave); }
    .confirmar { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .registro { margin: 1rem 0; padding: 1rem; background: var(--color-superficie); border: 1px solid var(--color-borde); border-radius: var(--radio); }
    .vacio { padding: 1.5rem 0; text-align: center; color: var(--color-suave); }
  `,
})
export class EntregaComponent implements OnInit {
  private readonly carros = inject(CarrosService);
  private readonly campoCarro = viewChild.required<ElementRef<HTMLInputElement>>('carro');

  readonly limite = LIMITE_LISTA;
  readonly hace = hace;
  readonly tipos = TIPOS;
  readonly etiquetas = ETIQUETAS_TIPO;
  /** El resultado de dar de alta un carro nuevo. */
  readonly registro = new Operacion();
  readonly operacion = new Operacion();
  /** El resultado de liberar desde la lista, aparte del de escribir el contenedor. */
  readonly liberacion = new Operacion();
  // Control reactivo: al vaciarlo, el campo se limpia en el acto (ver CargaComponent).
  readonly codigo = new FormControl('', { nonNullable: true });

  readonly enTransito = signal<Carro[]>([]);
  readonly busqueda = signal('');
  readonly cargando = signal(true);
  readonly errorLista = signal('');
  /** El carro que se está por liberar: pide una confirmación antes, porque no se puede deshacer. */
  readonly confirmando = signal<number | null>(null);
  /** Número escaneado que no existe: espera la confirmación para registrarlo (evita crear carros por un error de captura). */
  readonly porRegistrar = signal<string | null>(null);
  /** Proceso elegido por quien no tiene uno propio (administrador, almacén). */
  readonly tipoElegido = signal('');
  /** Se activa solo si el servidor no encuentra el carro en el catálogo de NOW y no sabe su proceso. */
  readonly pideProceso = signal(false);
  /** Momento de la última consulta: de aquí sale el "hace cuánto" de cada carro. */
  readonly ahora = signal(Date.now());

  readonly visibles = computed(() => {
    const texto = this.busqueda().trim().toUpperCase();
    const lista = this.enTransito();
    return texto ? lista.filter((carro) => carro.numero.toUpperCase().includes(texto)) : lista;
  });
  readonly mostrados = computed(() => this.visibles().slice(0, LIMITE_LISTA));

  constructor() {
    // Listo para escanear apenas se abre la pantalla.
    afterNextRender(() => this.campoCarro().nativeElement.focus());
  }

  ngOnInit(): void {
    this.cargarLista();
  }

  /** Con un solo campo, el Enter del lector envía el formulario por sí mismo. */
  enviar(evento: Event): void {
    evento.preventDefault();
    const numero = this.codigo.value.trim();
    if (!numero) {
      this.operacion.fallar('Escribe o escanea el número del carro.');
      return;
    }
    this.operacion.mensaje.set('');
    this.operacion.error.set('');
    this.registro.mensaje.set('');
    this.porRegistrar.set(null);
    this.pideProceso.set(false);
    this.tipoElegido.set('');

    this.carros.buscarPorNumero(numero).subscribe({
      next: (carro) => this.liberarEscaneado(carro),
      // Un número que no existe no es un error: es un carro nuevo que se ofrece registrar.
      error: (fallo) =>
        fallo instanceof CarroNoExiste
          ? this.porRegistrar.set(numero)
          : this.operacion.fallar(mensajeDeApi(fallo, 'No se pudo buscar el carro')),
    });
  }

  /** Solo un carro en tránsito se libera; en los otros estados se explica qué pasa, sin dar error de la API. */
  private liberarEscaneado(carro: Carro): void {
    if (carro.estado === 'disponible') {
      this.operacion.mensaje.set(`El carro ${carro.numero} ya estaba disponible: no hay nada que liberar`);
      this.alTerminar();
      return;
    }
    if (carro.estado === 'en_mantenimiento') {
      this.operacion.fallar(`El carro ${carro.numero} está en mantenimiento: registra su salida antes de liberarlo`);
      return;
    }
    this.operacion.ejecutar(
      this.carros.entregar(carro.id),
      (liberado) => mensajeLiberado(liberado, 'liberado'),
      'No se pudo liberar el carro',
      () => this.alTerminar(),
    );
  }

  private alTerminar(): void {
    this.codigo.reset();
    this.campoCarro().nativeElement.focus();
    this.cargarLista();
  }

  /** Libera el carro elegido en la lista, sin escanear nada. */
  liberar(carro: Carro): void {
    this.liberacion.ejecutar(
      this.carros.entregar(carro.id),
      (liberado) => mensajeLiberado(liberado, 'liberado'),
      'No se pudo liberar el carro',
      () => {
        this.confirmando.set(null);
        this.cargarLista();
      },
    );
  }

  /** Da de alta un carro que regresa vacío y aún no existía en el sistema: queda disponible. */
  registrar(numero: string): void {
    const tipo = this.pideProceso() ? (this.tipoElegido() as TipoCarro) : undefined;
    this.registro.ejecutar(
      this.carros.registrar(numero, tipo).pipe(
        // 422: el carro no está en el catálogo y su perfil no tiene proceso: hay que preguntarlo.
        tap({ error: (fallo) => fallo?.status === 422 && this.pideProceso.set(true) }),
      ),
      (carro) => mensajeLiberado(carro, 'registrado'),
      'No se pudo registrar el carro',
      () => {
        this.porRegistrar.set(null);
        this.alTerminar();
      },
    );
  }

  cargarLista(): void {
    this.carros.listarEnTransito().subscribe({
      next: (carros) => {
        this.enTransito.set(carros);
        this.ahora.set(Date.now());
        this.errorLista.set('');
        this.cargando.set(false);
      },
      error: (fallo) => {
        this.errorLista.set(mensajeDeApi(fallo, 'No se pudo cargar la lista de carros en tránsito'));
        this.cargando.set(false);
      },
    });
  }
}
