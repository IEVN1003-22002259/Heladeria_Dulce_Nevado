import { Component, Input } from '@angular/core';

/** Logo "Dulce Nevado" con el cono de helado */
@Component({
  selector: 'app-logo',
  template: `
    <div class="flex items-center gap-1.5 select-none">
      <svg [attr.width]="tam" [attr.height]="tam * 1.15" viewBox="0 0 48 56" aria-hidden="true">
        <path d="M12 28h24L24 54z" fill="#F2C48D" stroke="#C98F4E" stroke-width="1.5" stroke-linejoin="round"/>
        <path d="M17 33l10 10M22 30l10 10M15 38l5 5M31 32l-12 12M26 30l-9 9" stroke="#C98F4E" stroke-width="1" opacity=".7"/>
        <circle cx="17" cy="24" r="8" fill="#9FE0C9"/>
        <circle cx="31" cy="24" r="8" fill="#B9D7F5"/>
        <circle cx="24" cy="16" r="9" fill="#F49BAB"/>
        <circle cx="25" cy="5.5" r="3.5" fill="#E2455F"/>
        <path d="M25 2c1-1.5 3-2 4-1.5" stroke="#6B3F2A" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      </svg>
      <div class="leading-none">
        <span class="font-logo text-cafe block" [style.font-size.px]="tam * 0.48">Dulce</span>
        <span class="font-logo text-lila block -mt-0.5" [style.font-size.px]="tam * 0.4" [style.margin-left.px]="tam * 0.22">Nevado</span>
      </div>
    </div>
  `,
})
export class Logo {
  @Input() tam: number = 44;
}
