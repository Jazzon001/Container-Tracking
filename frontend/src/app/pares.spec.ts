import { Carro } from './carro.model';
import { agruparPares } from './pares';

const carro = (id: number, numero: string, tipo: Carro['tipo'] = 'poy', estado: Carro['estado'] = 'disponible', desde = '2026-12-16T10:00:00Z'): Carro => ({
  id, numero, tipo, estado, contenedor_elemento: null, estado_desde: desde,
});

describe('agruparPares', () => {
  it('los dos lados de un carro de POY cuentan como uno', () => {
    const [par, ...resto] = agruparPares([carro(1, 'P201A'), carro(2, 'P201B')]);
    expect(resto.length).toBe(0);
    expect(par.numero).toBe('P201 A+B');
    expect(par.numeros).toEqual(['P201A', 'P201B']);
  });

  it('no importa el orden en que llegan los lados', () => {
    expect(agruparPares([carro(1, 'P201B'), carro(2, 'P202A'), carro(3, 'P201A'), carro(4, 'P202B')]).length).toBe(2);
  });

  it('un carro sin su otro lado cuenta solo, con su número completo', () => {
    const unidades = agruparPares([carro(1, 'R001A')]);
    expect(unidades.length).toBe(1);
    expect(unidades[0].numero).toBe('R001A');
  });

  it('un carro sin lado (DP001) cuenta solo', () => {
    expect(agruparPares([carro(1, 'DP001'), carro(2, 'DP002')]).length).toBe(2);
  });

  it('DTY y Twisting no se juntan, aunque terminen en A y B', () => {
    expect(agruparPares([carro(1, 'D001A', 'dty'), carro(2, 'D001B', 'dty')]).length).toBe(2);
  });

  it('si los lados están en estados distintos, cada uno cuenta en el suyo', () => {
    const unidades = agruparPares([carro(1, 'P201A', 'poy', 'disponible'), carro(2, 'P201B', 'poy', 'en_transito')]);
    expect(unidades.map((u) => [u.numero, u.estado])).toEqual([['P201A', 'disponible'], ['P201B', 'en_transito']]);
  });

  it('el par muestra desde el momento más antiguo de sus lados', () => {
    const [par] = agruparPares([
      carro(1, 'P201A', 'poy', 'en_transito', '2026-12-16T10:00:00Z'),
      carro(2, 'P201B', 'poy', 'en_transito', '2026-12-16T09:00:00Z'),
    ]);
    expect(par.estado_desde).toBe('2026-12-16T09:00:00Z');
  });

  it('un número no se mezcla con otro parecido (P20A con P201B)', () => {
    expect(agruparPares([carro(1, 'P20A'), carro(2, 'P201B')]).length).toBe(2);
  });
});
