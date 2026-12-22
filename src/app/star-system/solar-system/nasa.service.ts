import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable, of, tap } from 'rxjs';

/** NASA's shared demo key allows only a few requests an hour, so replies are kept for the day. */
const API_KEY = 'DEMO_KEY';
const LUNAR_DISTANCE_KM = 384400;

export interface Asteroid {
  name: string;
  url: string;
  /** When it is closest to Earth. */
  time: number;
  lunarDistances: number;
  speed: number;
  /** Estimated size range, metres. */
  size: [number, number];
  hazardous: boolean;
}

interface NeoFeed {
  near_earth_objects: Record<string, {
    id: string;
    name: string;
    is_potentially_hazardous_asteroid: boolean;
    estimated_diameter: { meters: { estimated_diameter_min: number; estimated_diameter_max: number } };
    close_approach_data: {
      epoch_date_close_approach: number;
      miss_distance: { kilometers: string };
      relative_velocity: { kilometers_per_second: string };
    }[];
  }[]>;
}

/** Live data from NASA's Near Earth Object service, https://api.nasa.gov */
@Injectable({ providedIn: 'root' })
export class NasaService {
  constructor(private http: HttpClient) { }

  /** Asteroids passing Earth on the given UTC day, nearest first. */
  asteroids(date = new Date()): Observable<Asteroid[]> {
    const day = date.toISOString().slice(0, 10), cacheKey = 'nasa-asteroids';
    const cached = this.read(cacheKey);
    if (cached?.day === day) { return of(cached.asteroids); }
    return this.http.get<NeoFeed>('https://api.nasa.gov/neo/rest/v1/feed',
      { params: { start_date: day, end_date: day, api_key: API_KEY } }).pipe(
        map(feed => Object.values(feed.near_earth_objects).flat()
          .filter(neo => neo.close_approach_data.length > 0)
          .map(neo => {
            const pass = neo.close_approach_data[0], size = neo.estimated_diameter.meters;
            return {
              name: neo.name.replace(/^\((.*)\)$/, '$1'),
              url: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(neo.id)}`,
              time: pass.epoch_date_close_approach,
              lunarDistances: Number(pass.miss_distance.kilometers) / LUNAR_DISTANCE_KM,
              speed: Number(pass.relative_velocity.kilometers_per_second),
              size: [size.estimated_diameter_min, size.estimated_diameter_max] as [number, number],
              hazardous: neo.is_potentially_hazardous_asteroid
            };
          })
          .sort((a, b) => a.lunarDistances - b.lunarDistances)),
        tap(asteroids => this.write(cacheKey, { day, asteroids })));
  }

  // Storage can be unavailable (private windows, full quota); the data is then simply fetched again.
  private read(key: string): { day: string; asteroids: Asteroid[] } | null {
    try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
  }

  private write(key: string, value: unknown): void {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* see read() */ }
  }
}
