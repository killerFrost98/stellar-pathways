import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { Asteroid, NasaService } from './nasa.service';

@Component({
  selector: 'app-asteroids',
  standalone: true,
  imports: [CommonModule],
  template: `
    <button (click)="toggle()" [attr.aria-expanded]="open">Asteroids passing today</button>
    <div class="panel" *ngIf="open">
      <p *ngIf="message">{{ message }}</p>
      <table *ngIf="asteroids.length">
        <tr><th>Name</th><th title="Times the distance to the Moon">Moon distances</th><th>km/s</th><th>Size, m</th></tr>
        <tr *ngFor="let a of asteroids" [class.hazardous]="a.hazardous">
          <td><a [href]="a.url" target="_blank" rel="noopener">{{ a.name }}</a></td>
          <td>{{ a.lunarDistances | number: '1.1-1' }}</td>
          <td>{{ a.speed | number: '1.1-1' }}</td>
          <td>{{ a.size[0] | number: '1.0-0' }}–{{ a.size[1] | number: '1.0-0' }}</td>
        </tr>
      </table>
      <p *ngIf="asteroids.length">Live from NASA. Orange means large and close enough to be watched, not a danger today.</p>
    </div>`,
  styles: [`
    .panel { max-width: 320px; max-height: 40vh; overflow-y: auto; padding: 4px; color: white; font-size: 12px; background-color: rgba(0, 0, 0, 0.7); }
    table { color: inherit; font-size: inherit; }
    th, td { padding: 2px 6px; text-align: right; }
    th:first-child, td:first-child { text-align: left; }
    a { color: inherit; }
    .hazardous { color: #ffa500; }
    p { margin: 4px; }
  `]
})
export class AsteroidsComponent {
  open = false;
  asteroids: Asteroid[] = [];
  message = '';

  constructor(private nasa: NasaService) { }

  toggle(): void {
    this.open = !this.open;
    if (!this.open || this.asteroids.length) { return; }
    this.message = 'Loading…';
    this.nasa.asteroids().subscribe({
      next: list => { this.asteroids = list; this.message = list.length ? '' : 'NASA lists no close passes today.'; },
      error: (error: HttpErrorResponse) => {
        this.message = error.status === 429
          ? 'NASA limits how often this can be loaded. Please try again in an hour.'
          : 'NASA could not be reached. Please try again later.';
      }
    });
  }
}
