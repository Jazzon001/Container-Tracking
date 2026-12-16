import { Directive, ElementRef, inject } from '@angular/core';

/**
 * Hace que una caja de texto solo reciba mayúsculas (números de carro, contenedores, búsquedas).
 * Convierte lo escrito, lo pegado y lo escaneado, y deja el cursor donde estaba.
 *
 * No va en usuario ni contraseña: ahí las mayúsculas y minúsculas son distintas.
 */
@Directive({ selector: 'input[mayusculas]' })
export class MayusculasDirective {
  constructor() {
    const caja = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    // En la fase de captura, para convertir el texto antes de que lo lean el formulario
    // reactivo y los (input) de cada pantalla.
    caja.addEventListener(
      'input',
      () => {
        const mayusculas = caja.value.toUpperCase();
        if (mayusculas === caja.value) return;
        const { selectionStart, selectionEnd } = caja;
        caja.value = mayusculas;
        // Las cajas type="search" no admiten cursor en algunos navegadores: se ignora si falla.
        try {
          caja.setSelectionRange(selectionStart, selectionEnd);
        } catch {
          /* sin cursor que restaurar */
        }
      },
      true,
    );
  }
}
