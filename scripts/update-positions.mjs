// Refreshes src/assets/solar-system/positions/positions.json with today's
// positions and velocities from NASA JPL Horizons. Run: npm run update-positions
// (Horizons sends no CORS headers, so the browser cannot call it directly.)
import { writeFile } from 'node:fs/promises';

const IDS = {
  sun: 10, mercury: 199, venus: 299, earth: 399, moon: 301,
  mars: 4, jupiter: 5, saturn: 6, uranus: 7, neptune: 8, pluto: 9
};
const TDB_MINUS_UTC = 69.184; // seconds, since 2017

const day = process.argv[2] ?? new Date().toISOString().slice(0, 10);
const next = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);

async function stateOf(id) {
  const query = new URLSearchParams({
    format: 'json', COMMAND: `'${id}'`, OBJ_DATA: 'NO', EPHEM_TYPE: 'VECTORS', CENTER: "'500@0'",
    REF_PLANE: 'ECLIPTIC', REF_SYSTEM: 'ICRF', OUT_UNITS: 'KM-S', VEC_TABLE: '2', CSV_FORMAT: 'YES',
    START_TIME: `'${day}'`, STOP_TIME: `'${next}'`, STEP_SIZE: "'1d'"
  });
  const response = await fetch(`https://ssd.jpl.nasa.gov/api/horizons.api?${query}`);
  if (!response.ok) { throw new Error(`Horizons returned ${response.status} for ${id}`); }
  const { result } = await response.json();
  const row = result.split('$$SOE')[1]?.trim().split('\n')[0].split(',').slice(2, 8).map(Number);
  if (row?.length !== 6 || !row.every(Number.isFinite)) { throw new Error(`Unexpected reply for ${id}:\n${result}`); }
  return { r: row.slice(0, 3), v: row.slice(3) };
}

const bodies = {};
for (const [name, id] of Object.entries(IDS)) { bodies[name] = await stateOf(id); }
const epoch = new Date(Date.parse(day) - TDB_MINUS_UTC * 1000).toISOString();
const state = {
  source: 'NASA JPL Horizons, solar system barycentre, J2000 ecliptic, km and km/s', epoch, bodies
};
await writeFile(new URL('../src/assets/solar-system/positions/positions.json', import.meta.url),
  JSON.stringify(state, null, 2) + '\n');
console.log(`Saved positions for ${epoch}`);
