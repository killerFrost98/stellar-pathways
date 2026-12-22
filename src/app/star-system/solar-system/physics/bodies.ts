/**
 * Physical and display data for every simulated body.
 * gm: gravitational parameter in km^3/s^2 (JPL DE440). Mars and outward include their moons.
 * rotationHours: sidereal rotation period, negative when retrograde.
 */
export interface BodyInfo {
  key: BodyKey;
  name: string;
  gm: number;
  radiusKm: number;
  color: number;
  tiltDeg: number;
  rotationHours: number;
  dayTexture: string;
  nightTexture: string;
}

export const BODY_KEYS = [
  'sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'
] as const;
export type BodyKey = typeof BODY_KEYS[number];

const planet = (
  key: BodyKey, gm: number, radiusKm: number, color: number, tiltDeg: number, rotationHours: number,
  dayTexture = `2k_${key}.jpeg`, nightTexture = `2k_${key}_dark.png`
): BodyInfo => ({
  key, name: key[0].toUpperCase() + key.slice(1), gm, radiusKm, color, tiltDeg, rotationHours, dayTexture, nightTexture
});

export const BODIES: Record<BodyKey, BodyInfo> = {
  sun: planet('sun', 132712440041.279, 695700, 0xffffff, 7.25, 609.12, '', ''),
  mercury: planet('mercury', 22031.868551, 2439.7, 0xada8a5, 0.03, 1407.6),
  venus: planet('venus', 324858.592, 6051.8, 0xf8e2b0, 177.4, -5832.5),
  earth: planet('earth', 398600.435507, 6371.0, 0x6b93d6, 23.44, 23.9345,
    '8081_earthmap10k.jpg', '8081_earthlights10k.jpg'),
  moon: planet('moon', 4902.800118, 1737.4, 0xe5e5e5, 6.68, 655.72, '2k_moon.jpeg', 'moonuv_dark.jpg'),
  mars: planet('mars', 42828.375816, 3389.5, 0xe27b58, 25.19, 24.6229),
  jupiter: planet('jupiter', 126712764.1, 69911, 0x90614d, 3.13, 9.925),
  saturn: planet('saturn', 37940584.8418, 58232, 0xe2bf7d, 26.73, 10.656),
  uranus: planet('uranus', 5794556.4, 25362, 0xafdbf5, 97.77, -17.24),
  neptune: planet('neptune', 6836527.10058, 24622, 0x657ba6, 28.32, 16.11),
  pluto: planet('pluto', 975.5, 1188.3, 0xced2d9, 122.5, -153.29)
};

export const GM_SUN = BODIES.sun.gm;
export const AU_KM = 149597870.7;
export const DAY = 86400;
