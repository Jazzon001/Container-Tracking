import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, of, switchMap, throwError } from 'rxjs';
import { API_URL } from './api.config';
import { Carro, CarroLiberado, TipoCarro } from './carro.model';

/** El número escaneado o escrito no corresponde a ningún carro registrado. */
export class CarroNoExiste extends Error {
  constructor(numero: string) {
    super(`No existe un carro con el número ${numero}`);
  }
}

@Injectable({ providedIn: 'root' })
export class CarrosService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = inject(API_URL);

  /** Trae todos los carros. La pantalla los filtra y cuenta por su cuenta. */
  listar(): Observable<Carro[]> {
    return this.http.get<Carro[]>(`${this.apiUrl}/carros`);
  }

  /**
   * Los carros que ve cualquiera sin iniciar sesión (solo lectura, sin contenedor elemento).
   * Tienen la misma forma que los demás para reutilizar la pantalla de Carros.
   */
  listarPublico(): Observable<Carro[]> {
    return this.http
      .get<Omit<Carro, 'contenedor_elemento'>[]>(`${this.apiUrl}/publico/carros`)
      .pipe(map((carros) => carros.map((carro) => ({ ...carro, contenedor_elemento: null }))));
  }

  /** Los carros en tránsito: los que están por liberarse. La API trae solo los del proceso del usuario. */
  listarEnTransito(): Observable<Carro[]> {
    return this.http.get<Carro[]>(`${this.apiUrl}/carros`, { params: new HttpParams({ fromObject: { estado: 'en_transito' } }) });
  }

  /**
   * La API opera por id, pero las personas escanean el número del carro.
   * Falla con CarroNoExiste si ese número no está registrado.
   */
  buscarPorNumero(numero: string): Observable<Carro> {
    return this.buscarUno({ numero }, new CarroNoExiste(numero));
  }

  /** POY carga un carro: lo asocia con el código de su contenedor elemento. */
  cargarPorNumero(numero: string, contenedorElemento: string): Observable<Carro> {
    return this.buscarPorNumero(numero).pipe(
      switchMap((carro) =>
        this.http.post<Carro>(`${this.apiUrl}/carros/${carro.id}/carga`, {
          contenedor_elemento: contenedorElemento,
        }),
      ),
    );
  }

  /** Libera un carro elegido de la lista, sin escanear su contenedor elemento: queda disponible para POY. */
  entregar(carroId: number): Observable<CarroLiberado> {
    return this.http.post<CarroLiberado>(`${this.apiUrl}/carros/${carroId}/entrega`, {});
  }

  /**
   * Da de alta un carro que regresa vacío y aún no está en el sistema: queda disponible.
   * El proceso solo se envía si el perfil no tiene uno propio (administrador, almacén).
   */
  registrar(numero: string, tipo?: TipoCarro): Observable<CarroLiberado> {
    return this.http.post<CarroLiberado>(`${this.apiUrl}/carros/registro`, tipo ? { numero, tipo } : { numero });
  }

  /** Busca un carro por un campo exacto; si no hay ninguno, falla con el error indicado. */
  private buscarUno(filtro: Record<string, string>, noEncontrado: Error): Observable<Carro> {
    const params = new HttpParams({ fromObject: filtro });
    return this.http.get<Carro[]>(`${this.apiUrl}/carros`, { params }).pipe(
      map((carros) => carros[0]),
      switchMap((carro) => (carro ? of(carro) : throwError(() => noEncontrado))),
    );
  }
}
