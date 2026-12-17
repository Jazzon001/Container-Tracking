import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Carro } from './carro.model';
import { CarrosService } from './carros.service';
import { INTERVALO_PANEL_MS, LIMITE_FICHAS, PanelComponent } from './panel.component';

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
        { provide: INTERVALO_PANEL_MS, useValue: intervaloMs },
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

  it('muestra los tres procesos como botones (no desplegable), cada uno con su total de carros', async () => {
    await crear();
    expect(el.querySelector('select')).toBeNull();
    expect(el.querySelectorAll('.proceso').length).toBe(3);
    expect(proceso('POY').textContent).toContain('5');
    expect(proceso('DTY').textContent).toContain('1');
    expect(proceso('Twisting').textContent).toContain('1');
  });

  it('al abrir no hay nada presionado: sin tarjetas de estado ni lista', async () => {
    await crear();
    el.querySelectorAll('.proceso').forEach((b) => expect(b.getAttribute('aria-pressed')).toBe('false'));
    expect(el.querySelectorAll('.estado').length).toBe(0);
    expect(el.querySelectorAll('.ficha').length).toBe(0);
    expect(el.textContent).toContain('Elige un proceso');
  });

  it('al elegir un proceso aparecen las tres tarjetas de estado con su cantidad, aún sin lista', async () => {
    await crear();
    click(proceso('POY'));
    expect(proceso('POY').getAttribute('aria-pressed')).toBe('true');
    expect(estado('disponible').querySelector('.cantidad')?.textContent).toBe('2');
    expect(estado('en_transito').querySelector('.cantidad')?.textContent).toBe('2');
    expect(estado('en_mantenimiento').querySelector('.cantidad')?.textContent).toBe('1');
    expect(estado('disponible').textContent).toContain('40% de 5');
    expect(el.querySelectorAll('.ficha').length).toBe(0);
    expect(el.textContent).toContain('Elige un estado');
  });

  it('al elegir un estado muestra los números, en orden natural los disponibles', async () => {
    await crear();
    click(proceso('POY'));
    click(estado('disponible'));
    expect(numeros()).toEqual(['P2', 'P10']);
  });

  it('en tránsito muestra primero el que lleva más tiempo', async () => {
    await crear();
    click(proceso('POY'));
    click(estado('en_transito'));
    expect(numeros()).toEqual(['P4', 'P3']);
  });

  it('al cambiar de proceso vuelve a pedir el estado', async () => {
    await crear();
    click(proceso('POY'));
    click(estado('disponible'));
    click(proceso('DTY'));
    expect(estado('disponible').querySelector('.cantidad')?.textContent).toBe('1');
    expect(el.querySelectorAll('.ficha').length).toBe(0);
    click(estado('disponible'));
    expect(numeros()).toEqual(['D1']);
  });

  it('tocar de nuevo el proceso o el estado elegido lo suelta', async () => {
    await crear();
    click(proceso('POY'));
    click(estado('disponible'));
    click(estado('disponible'));
    expect(el.querySelectorAll('.ficha').length).toBe(0);
    click(proceso('POY'));
    expect(el.querySelectorAll('.estado').length).toBe(0);
  });

  it('busca por número, en mayúsculas', async () => {
    await crear();
    click(proceso('POY'));
    click(estado('disponible'));
    const caja = el.querySelector<HTMLInputElement>('input[name="buscar"]')!;
    caja.value = 'p1';
    caja.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(numeros()).toEqual(['P10']);
  });

  it('en POY, los dos lados de un carro (A y B) cuentan como uno, en el total y en el estado', async () => {
    const lados = [
      carro(1, 'P201A', 'poy', 'disponible'),
      carro(2, 'P201B', 'poy', 'disponible'),
      carro(3, 'P202A', 'poy', 'en_transito'),
      carro(4, 'P202B', 'poy', 'en_transito'),
    ];
    await crear(of(lados));
    expect(proceso('POY').textContent).toContain('2');
    click(proceso('POY'));
    expect(estado('disponible').querySelector('.cantidad')?.textContent).toBe('1');
    click(estado('disponible'));
    expect(numeros()).toEqual(['P201 A+B']);
  });

  it('al buscar un lado (P201B) aparece su par', async () => {
    await crear(of([carro(1, 'P201A', 'poy', 'disponible'), carro(2, 'P201B', 'poy', 'disponible'), carro(3, 'P300A', 'poy', 'disponible'), carro(4, 'P300B', 'poy', 'disponible')]));
    click(proceso('POY'));
    click(estado('disponible'));
    const caja = el.querySelector<HTMLInputElement>('input[name="buscar"]')!;
    caja.value = 'p201b';
    caja.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(numeros()).toEqual(['P201 A+B']);
  });

  it('nunca muestra contenedor elemento ni opciones de operar', async () => {
    await crear();
    click(proceso('POY'));
    click(estado('disponible'));
    expect(el.textContent).not.toMatch(/contenedor/i);
    expect(el.querySelector('form')).toBeNull();
  });

  it('con muchos carros muestra los primeros y avisa', async () => {
    const muchos = Array.from({ length: LIMITE_FICHAS + 5 }, (_, i) => carro(i + 1, `P${i + 1}`, 'poy', 'disponible'));
    await crear(of(muchos));
    click(proceso('POY'));
    click(estado('disponible'));
    expect(numeros().length).toBe(LIMITE_FICHAS);
    expect(el.querySelector('.nota')?.textContent).toContain(`${LIMITE_FICHAS} de ${LIMITE_FICHAS + 5}`);
  });

  it('avisa cuando no hay carros en ese estado', async () => {
    await crear(of(CARROS.filter((c) => c.id !== 7)));
    click(proceso('Twisting'));
    click(estado('disponible'));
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

  it('arriba solo dice "En vivo" y la hora: sin tarjeta de título ni botones', async () => {
    await crear();
    expect(el.querySelector('h1')).toBeNull();
    expect(el.querySelector('.vivo')?.textContent).toMatch(/En vivo · \d{1,2}:\d{2}/);
    expect(el.querySelector('.vivo button')).toBeNull();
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

  it('por defecto se actualiza cada pocos segundos, no cada medio minuto', () => {
    expect(TestBed.inject(INTERVALO_PANEL_MS)).toBeLessThanOrEqual(5000);
  });

  it('con la ventana en segundo plano no consulta', async () => {
    vi.useFakeTimers();
    try {
      await crear(of(CARROS), 1000);
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      listarPublico.mockClear();
      vi.advanceTimersByTime(5000);
      expect(listarPublico).not.toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
      vi.useRealTimers();
    }
  });

  it('al volver a la ventana consulta de inmediato', async () => {
    await crear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(listarPublico).toHaveBeenCalledTimes(2);
  });
});
