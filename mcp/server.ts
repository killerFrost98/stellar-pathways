import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { AU_KM, BODIES, BODY_KEYS } from '../src/app/star-system/solar-system/physics/bodies';
import { Ephemeris } from '../src/app/star-system/solar-system/physics/ephemeris';
import { LAGRANGE_KEYS } from '../src/app/star-system/solar-system/physics/lagrange';
import { Simulation, StartState } from '../src/app/star-system/solar-system/physics/simulation';
import { TRIPS } from '../src/app/star-system/solar-system/physics/trips';
import { distance, norm, sub } from '../src/app/star-system/solar-system/physics/vec3';
import positions from '../src/assets/solar-system/positions/positions.json';

const LIGHT_KM_PER_MINUTE = 299792.458 * 60;

const round = (x: number, digits = 6) => Number(x.toFixed(digits));

const date = z.string().refine(text => Number.isFinite(Date.parse(text)), 'Use a date such as 2030-01-18')
  .refine(text => Math.abs(Date.parse(text) - Date.parse(positions.epoch)) < 100 * 365.25 * 864e5,
    'The simulation covers about 100 years either side of today')
  .optional().describe('Date, ISO 8601, UTC. Defaults to now');
const body = z.enum(BODY_KEYS);

function simulationAt(when?: string): Simulation {
  const sim = new Simulation(positions as unknown as StartState);
  sim.advanceTo(when ? new Date(when) : new Date());
  return sim;
}

const reply = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] });

const server = new McpServer({ name: 'stellar-pathways', version: '1.0.0' });

server.registerTool('get_positions', {
  description: 'Where the Sun, planets, Moon and Pluto are on a date. Positions are relative to the Sun in the J2000 ecliptic frame.',
  inputSchema: { date, bodies: z.array(body).optional().describe('Defaults to all bodies') }
}, ({ date: when, bodies }) => {
  const sim = simulationAt(when), sun = sim.body('sun'), earth = sim.body('earth');
  return reply({
    date: sim.date.toISOString(),
    bodies: (bodies ?? BODY_KEYS).map(key => {
      const b = sim.body(key), r = sub(b.r, sun.r);
      return {
        name: BODIES[key].name,
        position_au: r.map(x => round(x / AU_KM)),
        velocity_km_s: sub(b.v, sun.v).map(x => round(x, 4)),
        distance_from_sun_au: round(norm(r) / AU_KM),
        distance_from_earth_au: round(distance(b.r, earth.r) / AU_KM)
      };
    })
  });
});

server.registerTool('get_distance', {
  description: 'Distance between two bodies on a date, and how long light takes to cross it.',
  inputSchema: { from: body, to: body, date }
}, ({ from, to, date: when }) => {
  const sim = simulationAt(when), km = distance(sim.body(from).r, sim.body(to).r);
  return reply({ date: sim.date.toISOString(), km: Math.round(km), au: round(km / AU_KM), light_minutes: round(km / LIGHT_KM_PER_MINUTE, 3) });
});

server.registerTool('get_lagrange_points', {
  description: 'Positions of the five Lagrange points of the Sun and Earth on a date, relative to the Sun.',
  inputSchema: { date }
}, ({ date: when }) => {
  const sim = simulationAt(when), sun = sim.body('sun'), earth = sim.body('earth'), points = sim.lagrangeSatellites();
  return reply({
    date: sim.date.toISOString(),
    points: LAGRANGE_KEYS.map(key => ({
      name: key.toUpperCase(),
      position_au: sub(points[key].r, sun.r).map(x => round(x / AU_KM)),
      distance_from_earth_km: Math.round(distance(points[key].r, earth.r))
    }))
  });
});

server.registerTool('plan_trip', {
  description: 'Plans the next trip from Earth after a date: launch and arrival dates, flight time and engine work. Trips: '
    + TRIPS.map(t => `${t.key} (${t.name})`).join(', ') + '.',
  inputSchema: { trip: z.enum(TRIPS.map(t => t.key) as [string, ...string[]]), date: date.describe('Earliest launch date. Defaults to now') }
}, ({ trip, date: when }) => {
  const sim = simulationAt(when), eph = new Ephemeris(sim.bodies, sim.timeMs);
  const planned = TRIPS.find(t => t.key === trip)!.plan(eph, 0);
  if (!planned) { return { ...reply({ error: 'No launch window was found after this date.' }), isError: true }; }
  const day = (t: number) => new Date(eph.startMs + t * 1000).toISOString().slice(0, 10);
  return reply({
    launch: day(planned.mission.plan.departure),
    arrival: day(planned.mission.plan.arrival),
    options: planned.rows.map(row => ({
      name: row.name, days: row.days, engine_km_s: round(row.deltaV, 2), arrival_speed_km_s: round(row.arrivalSpeed, 2)
    }))
  });
});

await server.connect(new StdioServerTransport());
