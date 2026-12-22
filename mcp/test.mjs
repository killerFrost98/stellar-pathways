// Talks to the built server the way an AI assistant would.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const client = new Client({ name: 'test', version: '1.0.0' });
const call = async (name, args = {}) => {
  const result = await client.callTool({ name, arguments: args });
  return result.isError ? result : JSON.parse(result.content[0].text);
};

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: ['dist/server.js'], cwd: import.meta.dirname })));
after(() => client.close());

test('lists its tools', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(t => t.name).sort(), ['get_distance', 'get_lagrange_points', 'get_positions', 'plan_trip']);
});

test('puts Earth nearest the Sun in early January', async () => {
  const { bodies } = await call('get_positions', { date: '2027-01-03', bodies: ['earth'] });
  assert.equal(bodies.length, 1);
  assert.ok(Math.abs(bodies[0].distance_from_sun_au - 0.9833) < 0.0002);
});

test('knows Mars comes close in February 2027 and was closest in August 2003', async () => {
  const near = await call('get_distance', { from: 'earth', to: 'mars', date: '2027-02-20' });
  assert.ok(Math.abs(near.au - 0.678) < 0.002, `${near.au}`);
  const record = await call('get_distance', { from: 'earth', to: 'mars', date: '2003-08-27T09:51:00Z' });
  assert.ok(Math.abs(record.km / 55.758e6 - 1) < 0.001, `${record.km}`);
});

test('returns all five Lagrange points', async () => {
  const { points } = await call('get_lagrange_points', { date: '2030-06-01' });
  assert.equal(points.length, 5);
  assert.ok(Math.abs(points[1].distance_from_earth_km - 1.52e6) < 3e4);
});

test('plans every trip', async () => {
  for (const [trip, launch] of [['hohmann', '2028'], ['fast', '20'], ['torch', '2027'], ['neptune', '2030']]) {
    const plan = await call('plan_trip', { trip, date: '2027-01-01' });
    assert.ok(plan.launch.startsWith(launch), `${trip}: ${plan.launch}`);
    assert.ok(plan.arrival > plan.launch);
  }
});

test('rejects bad input', async () => {
  for (const args of [{ date: 'someday' }, { date: '9999-01-01' }, { bodies: ['vulcan'] }]) {
    const result = await client.callTool({ name: 'get_positions', arguments: args }).catch(() => ({ isError: true }));
    assert.equal(result.isError, true);
  }
});
