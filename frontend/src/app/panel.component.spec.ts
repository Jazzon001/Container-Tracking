import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Carro } from './carro.model';
import { INTERVALO_ACTUALIZACION_MS } from './carros.component';
import { CarrosService } from './carros.service';
import { LIMITE_FICHAS, PanelComponent } from './panel.component';

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
const carro = (id: number, numero: string, tipo: Carro['tipo'], estado: Carro['estado'], horas = 1): Carro => ({
  id, numero, tipo, estado, contenedor_elemento: null, estado_desde: hace(horas),
});

const CARROS: Carro[] = [
  carro(1, 'P10', 'poy', 'disponible'),
  carro(2, 'P2', 'poy', 'disponible'),
  carro(3, 'P3', 'poy', 'en_transito', 5),
  carro(4, 'P4', 'poy', 'en_transito', 30),
  carro(5, 'P5', 'poy', 'en_mantenimiento'),
  carro(6, 'D1', 'dty', 'disponible'),
  carro(7, 'T1', 'twisting', 'en_transito'),
];

describe('PanelComponent', () => {
  let fixture: ComponentFixture<PanelComponent>;
  let el: HTMLElement;
  let listarPublico: ReturnType<typeof vi.fn>;

  async function crear(respuesta: unknown = of(CARROS), intervaloMs = 600_000) {
    listarPublico = vi.fn().mockReturnValue(respuesta);
    await TestBed.configureTestingModule({
      imports: [PanelComponent],
      providers: [
        { provide: CarrosService, useValue: { listarPublico } },
        { provide: INTERVALO_ACTUALIZACION_MS, useValue: intervaloMs },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PanelComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    el = fixture.nativeElement;
  }

  const proceso = (n: string) => [...el.querySelectorAll<HTMLButtonElement>('.proceso')].find((b) => b.textContent?.includes(n))!;
  const estado = (e: string) => el.querySelector<HTMLButtonElement>(`.estado[data-estado="${e}"]`)!;
  const numeros = () => [...el.querySelectorAll('.ficha strong')].map((n) => n.textContent);
  const click = (b: HTMLElement) => { b.click(); fixture.detectChanges(); };

  it('muestra los tres procesos como botones (no desplegable), con sus disponibles', async () => {
    await crear();
    expect(el.querySelector('select')).toBeNull();
    expect(el.querySelectorAll('.proceso').length).toBe(3);
    expect(proceso('POY').textContent).toContain('2');
    expect(proceso('DTY').textContent).toContain('1');
    expect(proceso('Twisting').textContent).toContain('0');
  });

  it('empieza en POY y muestra las tarjetas de los tres estados con su cantidad', async () => {
    await crear();
    expect(proceso('POY').getAttribute('aria-pressed')).toBe('true');
    expect(estado('disponible').querySelector('.cantidad')?.textContent).toBe('2');
    expect(estado('en_transito').querySelector('.cantidad')?.textContent).toBe('2');
    expect(estado('en_mantenimiento').querySelector('.cantidad')?.textContent).toBe('1');
  });

  it('muestra la parte de cada estado respecto del total del proceso', async () => {
    await crear();
    expect(estado('disponible').textContent).toContain('40% de 5');
  });

  it('empieza mostrando los números de los disponibles, en orden natural', async () => {
    await crear();
    expect(numeros()).toEqual(['P2', 'P10']);
  });

  it('al elegir otro proceso cambian las tarjetas y la lista', async () => {
    await crear();
    click(proceso('DTY'));
    expect(estado('disponible').querySelector('.cantidad')?.textContent).toBe('1');
    expect(numeros()).toEqual(['D1']);
  });

  it('al tocar un estado muestra sus números; en tránsito, primero el que lleva más tiempo', async () => {
    await crear();
    click(estado('en_transito'));
    expect(numeros()).toEqual(['P4', 'P3']);
    expect(estado('en_transito').getAttribute('aria-pressed')).toBe('true');
  });

  it('busca por número, en mayúsculas', async () => {
    await crear();
    const caja = el.querySelector<HTMLInputElement>('input[name="buscar"]')!;
    caja.value = 'p1';
    caja.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(numeros()).toEqual(['P10']);
  });

  it('nunca muestra contenedor elemento ni opciones de operar', async () => {
    await crear();
    expect(el.textContent).not.toMatch(/contenedor/i);
    expect(el.querySelector('form')).toBeNull();
  });

  it('con muchos carros muestra los primeros y avisa', async () => {
    const muchos = Array.from({ length: LIMITE_FICHAS + 5 }, (_, i) => carro(i + 1, `P${i + 1}`, 'poy', 'disponible'));
    await crear(of(muchos));
    expect(numeros().length).toBe(LIMITE_FICHAS);
    expect(el.querySelector('.nota')?.textContent).toContain(`${LIMITE_FICHAS} de ${LIMITE_FICHAS + 5}`);
  });

  it('avisa cuando no hay carros en ese estado', async () => {
    await crear();
    click(proceso('Twisting'));
    expect(el.querySelector('.vacio')?.textContent).toContain('No hay carros en este estado');
  });

  it('muestra "Cargando" y luego "En vivo"', async () => {
    const respuesta = new Subject<Carro[]>();
    await crear(respuesta);
    expect(el.querySelector('.vivo')?.textContent).toContain('Cargando');
    respuesta.next(CARROS);
    fixture.detectChanges();
    expect(el.querySelector('.vivo')?.textContent).toContain('En vivo');
  });

  it('si la API falla, lo dice sin romper la pantalla', async () => {
    await crear(throwError(() => ({ status: 0 })));
    expect(el.querySelector('.vivo')?.textContent).toContain('Sin conexión con el servidor');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No se pudieron cargar');
  });

  it('el botón Actualizar vuelve a consultar', async () => {
    await crear();
    click(el.querySelector<HTMLButtonElement>('.vivo button')!);
    expect(listarPublico).toHaveBeenCalledTimes(2);
  });

  it('vuelve a consultar solo cada cierto tiempo', async () => {
    vi.useFakeTimers();
    try {
      await crear(of(CARROS), 1000);
      vi.advanceTimersByTime(2100);
      expect(listarPublico.mock.calls.length).toBeGreaterThanOrEqual(3);
    } finally {
      vi.useRealTimers();
    }
  });

  it('al volver a la ventana consulta de inmediato', async () => {
    await crear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(listarPublico).toHaveBeenCalledTimes(2);
  });
});
