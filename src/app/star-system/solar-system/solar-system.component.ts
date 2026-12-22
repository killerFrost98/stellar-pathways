import { HttpClient } from '@angular/common/http';
import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { Subscription } from 'rxjs';
import { randomFact } from './facts';
import { BODIES, BODY_KEYS } from './physics/bodies';
import { Ephemeris } from './physics/ephemeris';
import { LAGRANGE_KEYS } from './physics/lagrange';
import { Mission } from './physics/mission';
import { Simulation, StartState } from './physics/simulation';
import { TRIPS, TripSummary } from './physics/trips';
import { SolarScene } from './solar-scene';

/** Longest real time a single frame may stand for, so a stalled tab does not skip months. */
const MAX_FRAME_SECONDS = 0.25;

@Component({
  selector: 'app-solar-system',
  templateUrl: './solar-system.component.html',
  styleUrls: ['./solar-system.component.css'],
})
export class SolarSystemComponent implements AfterViewInit, OnDestroy {
  @ViewChild('rendererCanvas') private canvas!: ElementRef<HTMLCanvasElement>;

  readonly planets = BODY_KEYS.filter(key => key !== 'sun').map(key => BODIES[key]);
  readonly lagrangeKeys = LAGRANGE_KEYS;
  readonly speeds = [
    { label: 'Real time', value: 1 },
    { label: '1 minute / s', value: 60 },
    { label: '1 hour / s', value: 3600 },
    { label: '1 day / s', value: 86400 },
    { label: '18 days / s', value: 1577844 },
    { label: '180 days / s', value: 15778440 }
  ];
  speed = 1577844;
  selected = '';
  utcTime = new Date();
  currentFact = '';
  loadError = '';
  paused = false;
  mission?: Mission;
  missionStatus = '';
  readonly trips = TRIPS;
  tripKey = TRIPS[0].key;
  /** Trips planned so far, for the comparison table. */
  comparison: TripSummary[] = [];

  private sim?: Simulation;
  private view?: SolarScene;
  private subscription?: Subscription;
  private ephemerisStart = 0;
  private frame = 0;
  private lastFrame = 0;

  constructor(private http: HttpClient) { }

  ngAfterViewInit(): void {
    this.subscription = this.http.get<StartState>('assets/solar-system/positions/positions.json').subscribe({
      next: start => this.start(start),
      error: () => { this.loadError = 'Could not load the planet positions. Please reload the page.'; }
    });
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    cancelAnimationFrame(this.frame);
    this.view?.dispose();
  }

  togglePause(): void { this.paused = !this.paused; }

  select(key: string): void {
    this.selected = key;
    this.currentFact = randomFact(key);
    // The satellite goes round every 93 minutes, so slow down enough to see it.
    if (key === 'leo' && this.speed > 60) { this.speed = 60; }
    this.view?.follow(key);
  }

  get missionActive(): boolean { return this.mission?.phase === 'waiting' || this.mission?.phase === 'cruise'; }

  startMission(): void {
    if (!this.sim) { return; }
    const eph = new Ephemeris(this.sim.bodies, this.sim.timeMs);
    const planned = this.trips.find(trip => trip.key === this.tripKey)!.plan(eph, 0);
    this.mission = planned?.mission;
    this.ephemerisStart = this.sim.timeMs;
    this.updateMission();
    if (planned) {
      const names = planned.rows.map(row => row.name);
      this.comparison = [...this.comparison.filter(row => !names.includes(row.name)), ...planned.rows];
    } else {
      this.missionStatus = 'No launch window found.';
    }
  }

  private updateMission(): void {
    const t = (this.sim!.timeMs - this.ephemerisStart) / 1000;
    this.mission?.advanceTo(t);
    this.missionStatus = this.mission?.status(t) ?? '';
    this.view?.showMission(this.mission);
  }

  private start(start: StartState): void {
    this.sim = new Simulation(start);
    this.sim.advanceTo(new Date());
    this.utcTime = this.sim.date;
    this.view = new SolarScene(this.canvas.nativeElement, this.sim, key => this.select(key));
    this.lastFrame = performance.now();
    this.frame = requestAnimationFrame(now => this.animate(now));
  }

  private animate(now: number): void {
    const elapsed = Math.min(Math.max(now - this.lastFrame, 0) / 1000, MAX_FRAME_SECONDS);
    this.lastFrame = now;
    if (!this.paused) {
      const dt = elapsed * this.speed;
      this.sim!.advance(dt);
      this.utcTime = this.sim!.date;
      this.view!.update(this.sim!, dt);
      if (this.missionActive) { this.updateMission(); }
      this.view!.twinkle(elapsed);
    }
    this.view!.render();
    this.frame = requestAnimationFrame(next => this.animate(next));
  }
}
