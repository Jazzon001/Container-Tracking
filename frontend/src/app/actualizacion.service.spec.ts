import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ActualizacionService, INTERVALO_REVISION_MS } from './actualizacion.service';

describe('ActualizacionService', () => {
  let servicio: ActualizacionService;
  let http: HttpTestingController;

  function estado(visible: boolean) {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visible ? 'visible' : 'hidden');
  }

  const respuestas = () => http.match((r) => r.url === '/version.json');
  const responder = (version: string) => respuestas().forEach((r) => r.flush({ version }));

  beforeEach(() => {
    vi.useFakeTimers();
    estado(true);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    servicio = TestBed.inject(ActualizacionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('al abrir consulta la versión y la toma como la actual: no hay aviso', () => {
    servicio.iniciar();
    responder('v1');
    expect(servicio.hayVersionNueva()).toBe(false);
  });

  it('cada 10 segundos vuelve a consultar y avisa cuando la versión cambió', () => {
    servicio.iniciar();
    responder('v1');

    vi.advanceTimersByTime(INTERVALO_REVISION_MS);
    responder('v1');
    expect(servicio.hayVersionNueva()).toBe(false);

    vi.advanceTimersByTime(INTERVALO_REVISION_MS);
    responder('v2');
    expect(servicio.hayVersionNueva()).toBe(true);
  });

  it('al volver del segundo plano revisa de inmediato, sin esperar los 10 segundos', () => {
    servicio.iniciar();
    responder('v1');

    estado(true);
    document.dispatchEvent(new Event('visibilitychange'));
    responder('v2');
    expect(servicio.hayVersionNueva()).toBe(true);
  });

  it('en segundo plano no consulta', () => {
    servicio.iniciar();
    responder('v1');

    estado(false);
    vi.advanceTimersByTime(INTERVALO_REVISION_MS * 3);
    expect(respuestas().length).toBe(0);
  });

  it('un fallo de red no avisa nada y se vuelve a intentar', () => {
    servicio.iniciar();
    respuestas().forEach((r) => r.error(new ProgressEvent('error')));
    expect(servicio.hayVersionNueva()).toBe(false);

    vi.advanceTimersByTime(INTERVALO_REVISION_MS);
    responder('v1');
    vi.advanceTimersByTime(INTERVALO_REVISION_MS);
    responder('v1');
    expect(servicio.hayVersionNueva()).toBe(false);
  });

  it('una vez avisado deja de consultar', () => {
    servicio.iniciar();
    responder('v1');
    vi.advanceTimersByTime(INTERVALO_REVISION_MS);
    responder('v2');

    vi.advanceTimersByTime(INTERVALO_REVISION_MS * 2);
    expect(respuestas().length).toBe(0);
  });

  it('iniciar dos veces no duplica las revisiones', () => {
    servicio.iniciar();
    servicio.iniciar();
    expect(respuestas().length).toBe(1);
  });
});
