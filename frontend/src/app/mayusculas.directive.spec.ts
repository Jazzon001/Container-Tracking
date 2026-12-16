import { Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { MayusculasDirective } from './mayusculas.directive';

@Component({
  imports: [ReactiveFormsModule, MayusculasDirective],
  template: `
    <input name="a" mayusculas [formControl]="control" />
    <input name="b" mayusculas #b [value]="texto()" (input)="texto.set(b.value)" />
    <input name="c" />
  `,
})
class Prueba {
  readonly control = new FormControl('', { nonNullable: true });
  readonly texto = signal('');
}

describe('MayusculasDirective', () => {
  function crear() {
    const fixture = TestBed.createComponent(Prueba);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const caja = (n: string) => el.querySelector<HTMLInputElement>(`input[name="${n}"]`)!;
    const escribir = (n: string, valor: string) => {
      caja(n).value = valor;
      caja(n).dispatchEvent(new Event('input'));
    };
    return { fixture, caja, escribir };
  }

  it('convierte a mayúsculas lo escrito y también el valor que lee el formulario reactivo', () => {
    const { fixture, caja, escribir } = crear();
    escribir('a', 'p450ad');
    expect(caja('a').value).toBe('P450AD');
    expect(fixture.componentInstance.control.value).toBe('P450AD');
  });

  it('el (input) de la pantalla ya recibe el texto en mayúsculas', () => {
    const { fixture, escribir } = crear();
    escribir('b', 'dp001');
    expect(fixture.componentInstance.texto()).toBe('DP001');
  });

  it('no toca las cajas que no lo piden (usuario, contraseña)', () => {
    const { caja, escribir } = crear();
    escribir('c', 'Ana');
    expect(caja('c').value).toBe('Ana');
  });
});
