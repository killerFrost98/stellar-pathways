import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AsteroidsComponent } from './asteroids.component';

const neo = (id: string, name: string, km: string, hazardous = false) => ({
  id, name, is_potentially_hazardous_asteroid: hazardous,
  estimated_diameter: { meters: { estimated_diameter_min: 10.2, estimated_diameter_max: 22.9 } },
  close_approach_data: [{
    epoch_date_close_approach: 1797980940000, miss_distance: { kilometers: km },
    relative_velocity: { kilometers_per_second: '4.7035' }
  }]
});

describe('AsteroidsComponent', () => {
  let http: HttpTestingController;
  const create = () => { const f = TestBed.createComponent(AsteroidsComponent); f.detectChanges(); return f; };
  const request = () => http.expectOne(r => r.url === 'https://api.nasa.gov/neo/rest/v1/feed');

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });

  it('asks NASA only when opened, sorts by distance and reuses the reply that day', () => {
    const fixture = create();
    http.expectNone(() => true);
    fixture.componentInstance.toggle();
    request().flush({ near_earth_objects: { d: [neo('1', '433 Far', '3844000', true), neo('2', '(2020 AB)', '192200')] } });
    fixture.detectChanges();
    const rows = [...fixture.nativeElement.querySelectorAll('tr')].slice(1).map((r: HTMLElement) => r.innerText.split(/\s*\t\s*/));
    expect(rows).toEqual([['2020 AB', '0.5', '4.7', '10–23'], ['433 Far', '10.0', '4.7', '10–23']]);
    expect(fixture.nativeElement.querySelectorAll('.hazardous').length).toBe(1);

    const again = create();
    again.componentInstance.toggle();
    expect(again.componentInstance.asteroids.length).toBe(2);
  });

  it('explains rate limits and failures, then lets you retry', () => {
    const { componentInstance: panel } = create();
    panel.toggle();
    request().flush('', { status: 429, statusText: 'Too Many Requests' });
    expect(panel.message).toContain('in an hour');
    panel.toggle(); panel.toggle();
    request().error(new ProgressEvent('error'));
    expect(panel.message).toContain('could not be reached');
  });
});
