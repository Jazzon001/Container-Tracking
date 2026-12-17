import { Carro } from './carro.model';

/** Lo que se cuenta y se muestra como "un carro": en POY, el par de lados A y B juntos. */
export interface UnidadDeConteo {
  /** El id de uno de sus carros: sirve para identificarla en la lista. */
  id: number;
  /** Lo que se ve: "P201 A+B" para un par, o el número completo si va solo. */
  numero: string;
  /** Los números completos que contiene (P201A, P201B): sirven para buscar. */
  numeros: string[];
  tipo: Carro['tipo'];
  estado: Carro['estado'];
  estado_desde: string;
}

const LADOS = /^(.+\d)([AB])$/;

/**
 * Junta en una sola unidad los dos lados de un carro de POY (P201A y P201B) cuando están en el
 * mismo estado: así cada par cuenta 1. Un carro sin lado, sin su otro lado, de otro proceso, o
 * cuyos lados no coinciden en estado (algo raro), cuenta por sí solo.
 */
export function agruparPares(carros: Carro[]): UnidadDeConteo[] {
  const unidades: UnidadDeConteo[] = [];
  const porPar = new Map<string, UnidadDeConteo>();

  for (const carro of carros) {
    const lados = carro.tipo === 'poy' ? LADOS.exec(carro.numero) : null;
    const clave = lados ? `${lados[1]}|${carro.estado}` : null;
    const par = clave ? porPar.get(clave) : undefined;

    if (par && lados) {
      par.numeros.push(carro.numero);
      par.numero = `${lados[1]} A+B`;
      // Se muestra desde cuándo lleva el que más tiempo lleva en ese estado.
      if (Date.parse(carro.estado_desde) < Date.parse(par.estado_desde)) par.estado_desde = carro.estado_desde;
      porPar.delete(clave!); // ya tiene sus dos lados
      continue;
    }

    const unidad: UnidadDeConteo = {
      id: carro.id,
      numero: carro.numero,
      numeros: [carro.numero],
      tipo: carro.tipo,
      estado: carro.estado,
      estado_desde: carro.estado_desde,
    };
    unidades.push(unidad);
    if (clave) porPar.set(clave, unidad);
  }
  return unidades;
}
