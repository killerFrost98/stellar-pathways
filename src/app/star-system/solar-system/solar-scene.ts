import {
  ArrowHelper, BoxGeometry, BufferGeometry, Camera, Color, DoubleSide, Group, Line, LineBasicMaterial, LineLoop, Mesh, MeshBasicMaterial,
  Object3D, PerspectiveCamera, RingGeometry, SRGBColorSpace, Scene, SphereGeometry, Sprite, SpriteMaterial, Texture, TextureLoader,
  Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { Earth3d } from './helpers/EarthComponent';
import { Planet } from './helpers/PlanetComponent';
import { StarPoints, Sun } from './helpers/SunComponent';
import { BODIES, BodyKey, GM_SUN } from './physics/bodies';
import { LAGRANGE_KEYS, LagrangeKey } from './physics/lagrange';
import { LowOrbit } from './physics/low-orbit';
import { Mission } from './physics/mission';
import { ellipsePoints, OBLIQUITY, siderealAngle } from './physics/orbit';
import { Simulation } from './physics/simulation';
import { add, scale, sub, Vec3 } from './physics/vec3';

const IMAGES = 'assets/solar-system/images/';
const RAD = Math.PI / 180;
/** Scene units per km. */
export const KM = 1e-7;
/** Planets are drawn this many times larger than life so they can be seen. */
export const SIZE_EXAGGERATION = 100;
/** The Moon would sit inside the enlarged Earth, so its distance from Earth is stretched on screen only. */
const MOON_DISTANCE_EXAGGERATION = 3;

/** Camera distance below which crowded labels appear, scene units. */
const CLOSE = 5;
/** How far the camera moves in to look at the low orbit satellite. */
const LOW_ORBIT_VIEW = 0.25;

/** Physics uses the ecliptic as the xy plane; the scene has ecliptic north along +y. */
export const toScene = (r: Vec3, target = new Vector3()): Vector3 =>
  target.set(r[0] * KM, r[2] * KM, -r[1] * KM);

const displayRadius = (key: BodyKey) => BODIES[key].radiusKm * KM * SIZE_EXAGGERATION;

/** Everything drawn on screen. It reads the simulation and never changes it. */
export class SolarScene {
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly controls: OrbitControls;
  private readonly renderer: WebGLRenderer;
  private readonly labels = new CSS2DRenderer();
  private readonly textures = new TextureLoader();
  private readonly sun = new Sun();
  private readonly stars: StarPoints;
  private readonly planets = new Map<BodyKey, Planet>();
  private readonly earth: Earth3d;
  private readonly moonOrbit: LineLoop;
  private readonly targets = new Map<string, Object3D>();
  private readonly satellites = new Map<LagrangeKey, Object3D>();
  private readonly lowOrbit = new LowOrbit();
  private readonly station = this.satelliteModel(0.004);
  private readonly stationOrbit: LineLoop;
  private readonly rocket = new Group();
  private readonly rocketArrow = new ArrowHelper(new Vector3(1, 0, 0), new Vector3(), 0.4, 0xff0000);
  private readonly rocketPath: Line;
  /** Labels that would cover a neighbour's from afar, so they only show up close. */
  private readonly closeLabels: CSS2DObject[] = [];
  private followed?: Object3D;
  private readonly lastFollowed = new Vector3();
  private readonly resizeObserver = () => this.resize();

  constructor(canvas: HTMLCanvasElement, sim: Simulation, private readonly onSelect: (key: string) => void) {
    this.camera = new PerspectiveCamera(45, 1, .0001, 3000);
    this.camera.position.set(0, 100, 0);
    this.scene.background = new Color(0x141414);
    this.renderer = new WebGLRenderer({ antialias: true, canvas });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.labels.domElement.style.position = 'absolute';
    this.labels.domElement.style.top = '0px';
    document.body.appendChild(this.labels.domElement);
    this.controls = new OrbitControls(this.camera, this.labels.domElement);

    this.sun.setModelOne(IMAGES + 'lens_flare_1.jpeg', IMAGES + 'lens_flare_circle_64x64.jpeg',
      IMAGES + 'lens_flare_hexagon_256x256.jpeg');
    this.scene.add(this.sun);

    const ring = this.textures.load(IMAGES + 'ring.png');
    for (const body of sim.bodies) {
      const key = body.key as BodyKey;
      if (key !== 'sun' && key !== 'earth') { this.addPlanet(key, ring); }
    }
    this.earth = this.addEarth(ring);
    this.addSaturnRing();

    this.stars = new StarPoints(10000, this.textures.load(IMAGES + 'eyes_nasa.png', t => { t.colorSpace = SRGBColorSpace; }));
    this.scene.add(this.stars);

    const sunBody = sim.body('sun');
    for (const body of sim.bodies) {
      const key = body.key as BodyKey;
      if (key === 'sun' || key === 'moon') { continue; }
      const points = ellipsePoints(sub(body.r, sunBody.r), sub(body.v, sunBody.v), GM_SUN + body.gm, 1024);
      this.scene.add(this.line(points.map(p => toScene(add(p, sunBody.r))), BODIES[key].color));
    }
    this.moonOrbit = this.line(this.moonOrbitPoints(sim), BODIES.moon.color);
    this.scene.add(this.moonOrbit);

    for (const key of LAGRANGE_KEYS) {
      const satellite = this.satelliteModel(0.012);
      this.register(key, key.toUpperCase(), satellite, 0.012, key === 'l1' || key === 'l2');
      this.satellites.set(key, satellite);
      this.scene.add(satellite);
    }

    this.register('leo', 'Low orbit satellite', this.station, 0.004, true);
    this.stationOrbit = this.line(this.lowOrbit.ring(sim.timeMs).map(r => this.aboveEarth(r)), 0xffd27f);
    this.scene.add(this.station, this.stationOrbit);

    this.rocket.add(this.rocketArrow, new Mesh(new SphereGeometry(0.03, 16, 16), new MeshBasicMaterial({ color: 0xffffff })));
    this.register('rocket', 'Rocket', this.rocket, 0.03);
    this.rocket.visible = false;
    this.rocketPath = new Line(new BufferGeometry(), new LineBasicMaterial({ color: 0xff5555 }));
    this.rocketPath.frustumCulled = false;
    this.scene.add(this.rocket, this.rocketPath);

    window.addEventListener('resize', this.resizeObserver);
    this.resize();
    this.update(sim, 0);
  }

  /** Moves everything to match the simulation. dt is the simulated time that passed, in seconds. */
  update(sim: Simulation, dt: number): void {
    this.sun.setPosition(...toScene(sim.body('sun').r).toArray());
    const earthBody = sim.body('earth');
    for (const [key, mesh] of this.planets) {
      const body = sim.body(key);
      const r = key === 'moon'
        ? add(earthBody.r, scale(sub(body.r, earthBody.r), MOON_DISTANCE_EXAGGERATION))
        : body.r;
      mesh.updateFromRK4(toScene(r), 2 * Math.PI * dt / (BODIES[key].rotationHours * 3600));
    }
    this.earth.setPosition(...toScene(earthBody.r).toArray());
    this.earth.rotation.set(-OBLIQUITY, siderealAngle(sim.timeMs), 0);
    this.earth.setSunOrigin();
    this.earth.updateAllRotations();
    this.moonOrbit.position.copy(this.earth.position);
    this.updateLowOrbit(sim, dt);
    const states = sim.lagrangeSatellites();
    for (const [key, satellite] of this.satellites) { toScene(states[key].r, satellite.position); }
  }

  /** Shows the rocket of a mission and the path it has flown, or hides both. */
  showMission(mission?: Mission): void {
    const { rocket } = this;
    rocket.visible = mission?.phase === 'cruise';
    if (!mission) { this.drawPath([]); }
    if (!mission?.rocket) { return; }
    toScene(mission.rocket.r, rocket.position);
    this.rocketArrow.setDirection(toScene(mission.rocket.v).normalize());
    this.drawPath(mission.path);
  }

  twinkle(seconds: number): void { this.stars.twinkle(seconds); }

  render(): void {
    if (this.followed) {
      const now = this.followed.getWorldPosition(new Vector3());
      this.camera.position.add(now).sub(this.lastFollowed);
      this.controls.target.copy(now);
      this.lastFollowed.copy(now);
    }
    this.controls.update();
    for (const label of this.closeLabels) {
      label.visible = label.parent!.position.distanceTo(this.camera.position) < CLOSE;
    }
    this.renderer.render(this.scene, this.camera);
    this.labels.render(this.scene, this.camera);
  }

  /** Keeps the camera pointed at an object as it moves. */
  follow(key: string): void {
    const target = this.targets.get(key);
    if (!target) { return; }
    this.followed = target;
    target.getWorldPosition(this.lastFollowed);
    if (key === 'leo') {
      const outward = this.lastFollowed.clone().sub(this.earth.position).setLength(LOW_ORBIT_VIEW);
      this.camera.position.copy(this.lastFollowed).add(outward);
    }
  }

  resize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.labels.setSize(window.innerWidth, window.innerHeight);
  }

  dispose(): void {
    window.removeEventListener('resize', this.resizeObserver);
    this.controls.dispose();
    this.renderer.dispose();
    this.labels.domElement.remove();
  }

  private addPlanet(key: BodyKey, ring: Texture): void {
    const info = BODIES[key];
    const mesh = new Planet(displayRadius(key), info.color, this.camera, this.scene);
    const start = [0, 0, 0];
    const day = IMAGES + info.dayTexture, night = IMAGES + info.nightTexture;
    if (key === 'moon') {
      mesh.initWithoutRing(day, night, start, info.tiltDeg * RAD);
      this.targets.set(key, mesh);
    } else {
      mesh.init(day, night, start, info.tiltDeg * RAD, ring);
      this.register(key, info.name, mesh, mesh.r);
    }
    this.scene.add(mesh);
    this.planets.set(key, mesh);
  }

  private addEarth(ring: Texture): Earth3d {
    const earth = new Earth3d(this.camera as Camera);
    const radius = displayRadius('earth'), color = BODIES.earth.color;
    earth.loadTextures(IMAGES + BODIES.earth.dayTexture, IMAGES + BODIES.earth.nightTexture);
    earth.add(new ArrowHelper(new Vector3(0, 1, 0), new Vector3(), radius * 1.5, color));
    earth.add(new Sprite(new SpriteMaterial({ map: ring, color, depthTest: false })));
    this.register('earth', 'Earth', earth, radius);
    this.scene.add(earth);
    return earth;
  }

  private addSaturnRing(): void {
    const saturn = this.planets.get('saturn')!;
    const inner = saturn.r * 1.3, outer = saturn.r * 2.3, middle = (inner + outer) / 2;
    const geometry = new RingGeometry(inner, outer, 128);
    const position = geometry.attributes['position'], point = new Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      geometry.attributes['uv'].setXY(i, point.length() < middle ? 0 : 1, 1);
    }
    const ring = new Mesh(geometry, new MeshBasicMaterial({
      map: this.textures.load(IMAGES + '2k_saturn_ring_alpha.png'), side: DoubleSide, transparent: true
    }));
    ring.rotation.x = Math.PI / 2;
    saturn.add(ring);
  }

  private updateLowOrbit(sim: Simulation, dt: number): void {
    const center = this.earth.position;
    this.stationOrbit.position.copy(center);
    this.stationOrbit.geometry.setFromPoints(this.lowOrbit.ring(sim.timeMs).map(r => this.aboveEarth(r)));
    this.station.position.copy(this.aboveEarth(this.lowOrbit.position(sim.timeMs))).add(center);
    // When a frame covers a good part of a revolution the satellite would only flicker, so show just its orbit.
    this.station.visible = dt < this.lowOrbit.period / 8;
  }

  /** Offsets near Earth are enlarged together with Earth itself, so altitudes keep their true proportions. */
  private aboveEarth(r: Vec3): Vector3 { return toScene(scale(r, SIZE_EXAGGERATION)); }

  /** A box with two solar panels. */
  private satelliteModel(size: number): Group {
    const model = new Group();
    model.add(new Mesh(new BoxGeometry(size, size, size), new MeshBasicMaterial({ color: 0xffd27f })));
    for (const side of [-1, 1]) {
      const panel = new Mesh(new BoxGeometry(size * 1.6, size * 0.1, size * 0.8), new MeshBasicMaterial({ color: 0x4f81ff }));
      panel.position.x = side * size * 1.4;
      model.add(panel);
    }
    return model;
  }

  private moonOrbitPoints(sim: Simulation): Vector3[] {
    const earth = sim.body('earth'), moon = sim.body('moon');
    return ellipsePoints(sub(moon.r, earth.r), sub(moon.v, earth.v), earth.gm + moon.gm, 256)
      .map(p => toScene(scale(p, MOON_DISTANCE_EXAGGERATION)));
  }

  private drawPath(path: Vec3[]): void {
    this.rocketPath.geometry.dispose();
    this.rocketPath.geometry = new BufferGeometry().setFromPoints(path.map(r => toScene(r)));
    this.rocketPath.visible = path.length > 1;
  }

  private line(points: Vector3[], color: number): LineLoop {
    const line = new LineLoop(new BufferGeometry().setFromPoints(points), new LineBasicMaterial({ color }));
    line.frustumCulled = false;
    return line;
  }

  /** Makes an object selectable and gives it a clickable label. */
  private register(key: string, name: string, object: Object3D, radius: number, onlyClose = false): void {
    this.targets.set(key, object);
    const element = document.createElement('div');
    element.className = 'markerLabel';
    element.textContent = name;
    element.style.color = 'white';
    element.addEventListener('pointerdown', () => this.onSelect(key));
    const label = new CSS2DObject(element);
    label.position.set(radius * 1.25, radius * 1.25, 0);
    label.center.set(0, 1);
    object.add(label);
    if (onlyClose) { this.closeLabels.push(label); }
  }
}
