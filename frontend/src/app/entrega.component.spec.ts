import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { Carro } from './carro.model';
import { CarroNoExiste, CarrosService } from './carros.service';
import { EntregaComponent, LIMITE_LISTA } from './entrega.component';

const DISPONIBLE: Carro = {
  id: 1,
  numero: 'P001A',
  tipo: 'poy',
  estado: 'disponible',
  contenedor_elemento: null,
  estado_desde: '2026-11-12T12:00:00Z',
};

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();

const EN_TRANSITO: Carro[] = [
  { id: 1, numero: 'P001A', tipo: 'poy', estado: 'en_transito', contenedor_elemento: '100123', estado_desde: hace(5) },
  { id: 2, numero: 'P002B', tipo: 'poy', estado: 'en_transito', contenedor_elemento: '100222', estado_desde: hace(30) },
  { id: 3, numero: 'P010A', tipo: 'poy', estado: 'en_transito', contenedor_elemento: null, estado_desde: hace(1) },
];

describe('EntregaComponent', () => {
  let fixture: ComponentFixture<EntregaComponent>;
  let el: HTMLElement;
  let buscarPorNumero: ReturnType<typeof vi.fn>;
  let listarEnTransito: ReturnType<typeof vi.fn>;
  let entregar: ReturnType<typeof vi.fn>;
  let registrar: ReturnType<typeof vi.fn>;

  async function crear(respuesta: unknown = of(EN_TRANSITO[0]), lista: unknown = of(EN_TRANSITO)) {
    buscarPorNumero = vi.fn().mockReturnValue(respuesta);
    listarEnTransito = vi.fn().mockReturnValue(lista);
    entregar = vi.fn().mockReturnValue(of({ ...DISPONIBLE, numero: 'P001A' }));
    registrar = vi.fn().mockReturnValue(of({ ...DISPONIBLE, numero: 'P999A' }));
    await TestBed.configureTestingModule({
      imports: [EntregaComponent],
      providers: [
        { provide: CarrosService, useValue: { buscarPorNumero, listarEnTransito, entregar, registrar } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(EntregaComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    el = fixture.nativeElement;
  }

  const campo = () => el.querySelector<HTMLInputElement>('input[name="carro"]')!;

  function escribir(valor: string) {
    campo().value = valor;
    campo().dispatchEvent(new Event('input'));
  }

  async function enviar() {
    el.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('el formulario pide el número del carro, no el contenedor elemento', async () => {
    await crear();
    expect(el.querySelector('form')!.querySelectorAll('input').length).toBe(1);
    expect(el.querySelector('label')?.textContent).toContain('Número de carro');
    expect(el.querySelector('form')!.textContent).not.toContain('Contenedor');
  });

  it('el número se escribe en mayúsculas', async () => {
    await crear();
    escribir('p001a');
    expect(campo().value).toBe('P001A');
  });

  it('abre con el cursor en el campo, listo para escanear', async () => {
    await crear();
    expect(document.activeElement).toBe(campo());
  });

  it('busca el carro por su número (sin espacios sobrantes) y lo libera', async () => {
    await crear();
    escribir('  P001A ');
    await enviar();

    expect(buscarPorNumero).toHaveBeenCalledWith('P001A');
    expect(entregar).toHaveBeenCalledWith(DISPONIBLE.id);
  });

  it('confirma con el carro liberado, limpia el campo y vuelve a él', async () => {
    await crear();
    escribir('P001A');
    await enviar();

    expect(el.querySelector('form [role="status"]')?.textContent).toContain('Carro P001A liberado');
    expect(campo().value).toBe('');
    expect(document.activeElement).toBe(campo());
  });

  it('si se liberó también el otro lado (A y B), lo dice en el mismo mensaje', async () => {
    await crear();
    entregar.mockReturnValue(
      of({ ...DISPONIBLE, numero: 'P201A', pareja: { ...DISPONIBLE, id: 9, numero: 'P201B' } }),
    );
    escribir('P201A');
    await enviar();

    expect(el.querySelector('form [role="status"]')?.textContent).toContain(
      'Carros P201A y P201B liberados: ya están disponibles para POY',
    );
  });

  it('pide un número si el campo está vacío', async () => {
    await crear();
    await enviar();

    expect(buscarPorNumero).not.toHaveBeenCalled();
    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('Escribe o escanea');
  });

  it('muestra el mensaje de la API y conserva lo escrito si no se puede liberar', async () => {
    await crear();
    entregar.mockReturnValue(throwError(() => ({ status: 409, error: { detail: 'El carro no está en tránsito' } })));
    escribir('P001A');
    await enviar();

    expect(el.querySelector('form [role="alert"]')?.textContent).toContain('El carro no está en tránsito');
    expect(campo().value).toBe('P001A');
  });

  describe('carro que no está en tránsito', () => {
    it('si ya está disponible, lo avisa sin error y no llama a la API de liberar', async () => {
      await crear(of({ ...DISPONIBLE, estado: 'disponible' }));
      escribir('P001A');
      await enviar();

      expect(entregar).not.toHaveBeenCalled();
      expect(el.querySelector('form [role="status"]')?.textContent).toContain('ya estaba disponible');
      expect(el.querySelector('form [role="alert"]')).toBeNull();
      expect(campo().value).toBe('');
    });

    it('si está en mantenimiento, pide registrar su salida primero', async () => {
      await crear(of({ ...DISPONIBLE, estado: 'en_mantenimiento' }));
      escribir('P001A');
      await enviar();

      expect(entregar).not.toHaveBeenCalled();
      expect(el.querySelector('form [role="alert"]')?.textContent).toContain('está en mantenimiento');
    });
  });

  describe('carro que aún no está en el sistema', () => {
    const confirmar = () =>
      [...el.querySelectorAll<HTMLButtonElement>('.registro button')].find((b) => b.textContent?.includes('Sí, registrar'));

    async function escanearNuevo() {
      await crear(throwError(() => new CarroNoExiste('P999A')), of(EN_TRANSITO));
      escribir('P999A');
      await enviar();
    }

    it('no lo trata como error: ofrece registrarlo y no libera nada todavía', async () => {
      await escanearNuevo();
      expect(el.querySelector('form [role="alert"]')).toBeNull();
      expect(el.querySelector('.registro')?.textContent).toContain('P999A no está en el sistema');
      expect(registrar).not.toHaveBeenCalled();
    });

    it('al confirmar lo registra con el proceso del perfil y deja el campo listo', async () => {
      await escanearNuevo();
      confirmar()!.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(registrar).toHaveBeenCalledWith('P999A', undefined);
      expect(el.querySelector('.registro')).toBeNull();
      expect(el.textContent).toContain('Carro P999A registrado');
      expect(campo().value).toBe('');
    });

    it('cancelar no registra nada', async () => {
      await escanearNuevo();
      [...el.querySelectorAll<HTMLButtonElement>('.registro button')].find((b) => b.textContent?.includes('Cancelar'))!.click();
      fixture.detectChanges();
      expect(registrar).not.toHaveBeenCalled();
      expect(el.querySelector('.registro')).toBeNull();
    });

    it('no pregunta el proceso mientras el servidor sepa cuál es (catálogo o perfil)', async () => {
      await escanearNuevo();
      expect(el.querySelector('select[name="proceso"]')).toBeNull();
    });

    it('si el servidor no lo sabe (422), pregunta el proceso y registra con el elegido', async () => {
      await escanearNuevo();
      registrar.mockReturnValueOnce(throwError(() => ({ status: 422, error: { detail: 'Este carro no está en el catálogo' } })));
      confirmar()!.click();
      fixture.detectChanges();
      await fixture.whenStable();

      expect(registrar).toHaveBeenCalledWith('P999A', undefined);
      expect(el.querySelector('.registro')?.textContent).toContain('No está en el catálogo de NOW');
      expect(confirmar()!.disabled).toBe(true);

      const proceso = el.querySelector<HTMLSelectElement>('select[name="proceso"]')!;
      proceso.value = 'dty';
      proceso.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      confirmar()!.click();

      expect(registrar).toHaveBeenLastCalledWith('P999A', 'dty');
    });

    it('muestra el error de la API si no se puede registrar', async () => {
      await escanearNuevo();
      registrar.mockReturnValue(throwError(() => ({ status: 403, error: { detail: 'No tienes permiso para esta operación' } })));
      confirmar()!.click();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(el.querySelector('.registro [role="alert"]')?.textContent).toContain('No tienes permiso');
    });
  });

  describe('liberar por carro, sin escáner', () => {
    const filas = () => Array.from(el.querySelectorAll('li.carro'));
    const buscar = (texto: string) => {
      const caja = el.querySelector<HTMLInputElement>('input[name="buscar"]')!;
      caja.value = texto;
      caja.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const boton = (texto: string, dentro: ParentNode = el) =>
      Array.from(dentro.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent?.trim() === texto);

    async function liberarPrimero() {
      boton('Liberar', filas()[0])!.click();
      fixture.detectChanges();
      boton('Sí, liberar')!.click();
      fixture.detectChanges();
      await fixture.whenStable();
    }

    it('trae la lista de los carros en tránsito al abrir', async () => {
      await crear();
      expect(listarEnTransito).toHaveBeenCalled();
      expect(filas().length).toBe(3);
      expect(filas()[0].textContent).toContain('P001A');
      expect(filas()[0].textContent).toContain('Contenedor 100123');
      expect(filas()[0].textContent).toContain('En tránsito hace 5 h');
    });

    it('un carro sin contenedor registrado se muestra sin esa línea', async () => {
      await crear();
      expect(filas()[2].textContent).not.toContain('Contenedor');
    });

    it('busca por carro, sin importar mayúsculas', async () => {
      await crear();
      buscar('p002');
      expect(filas().length).toBe(1);
      expect(filas()[0].textContent).toContain('P002B');
      expect(el.textContent).toContain('1 de 3 carros en tránsito');
    });

    it('avisa si la búsqueda no encuentra ningún carro', async () => {
      await crear();
      buscar('ZZZ');
      expect(el.textContent).toContain('No hay carros en tránsito para mostrar');
    });

    it('pide confirmación antes de liberar, porque no se puede deshacer', async () => {
      await crear();
      boton('Liberar', filas()[0])!.click();
      fixture.detectChanges();

      expect(entregar).not.toHaveBeenCalled();
      expect(filas()[0].textContent).toContain('¿Liberar P001A?');
    });

    it('cancelar la confirmación no libera nada y vuelve al botón', async () => {
      await crear();
      boton('Liberar', filas()[0])!.click();
      fixture.detectChanges();
      boton('Cancelar')!.click();
      fixture.detectChanges();

      expect(entregar).not.toHaveBeenCalled();
      expect(boton('Liberar', filas()[0])).toBeTruthy();
    });

    it('libera el carro elegido por su id, avisa y vuelve a pedir la lista', async () => {
      await crear();
      await liberarPrimero();

      expect(entregar).toHaveBeenCalledWith(1);
      expect(el.querySelector('section [role="status"]')?.textContent).toContain('Carro P001A liberado');
      expect(listarEnTransito).toHaveBeenCalledTimes(2);
    });

    it('muestra el mensaje de la API si no se pudo liberar y deja la confirmación abierta', async () => {
      await crear();
      entregar.mockReturnValue(throwError(() => ({ status: 409, error: { detail: 'El carro no está en tránsito' } })));
      await liberarPrimero();

      expect(el.querySelector('section [role="alert"]')?.textContent).toContain('El carro no está en tránsito');
      expect(filas()[0].textContent).toContain('¿Liberar P001A?');
    });

    it('mientras libera no deja confirmar otra vez', async () => {
      await crear();
      const pendiente = new Subject<Carro>();
      entregar.mockReturnValue(pendiente);
      boton('Liberar', filas()[0])!.click();
      fixture.detectChanges();
      boton('Sí, liberar')!.click();
      fixture.detectChanges();

      expect(boton('Sí, liberar')!.disabled).toBe(true);
    });

    it('recibir con el contenedor también actualiza la lista', async () => {
      await crear();
      escribir('100123');
      await enviar();
      expect(listarEnTransito).toHaveBeenCalledTimes(2);
    });

    it('el botón Actualizar vuelve a pedir la lista', async () => {
      await crear();
      boton('Actualizar')!.click();
      fixture.detectChanges();
      expect(listarEnTransito).toHaveBeenCalledTimes(2);
    });

    it('si la lista no carga, lo dice y la pantalla sigue sirviendo para escanear', async () => {
      await crear(of(DISPONIBLE), throwError(() => ({ status: 0 })));
      expect(el.querySelector('section [role="alert"]')?.textContent).toContain('No se pudo conectar con el servidor');
      escribir('P001A');
      await enviar();
      expect(buscarPorNumero).toHaveBeenCalledWith('P001A');
    });

    it('con muchos carros muestra los primeros y pide acotar con la búsqueda', async () => {
      const muchos = Array.from({ length: LIMITE_LISTA + 5 }, (_, i) => ({
        ...EN_TRANSITO[0],
        id: i + 1,
        numero: `P${String(i + 1).padStart(3, '0')}A`,
      }));
      await crear(of(DISPONIBLE), of(muchos));

      expect(filas().length).toBe(LIMITE_LISTA);
      expect(el.textContent).toContain(`Se muestran los primeros ${LIMITE_LISTA}`);
      buscar('P055');
      expect(filas().length).toBe(1);
    });
  });
});
