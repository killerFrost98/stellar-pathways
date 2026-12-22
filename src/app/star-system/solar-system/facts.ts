const FACTS: Record<string, string[]> = {
  mercury: [
    "It’s not known who discovered Mercury",
    "Up until 1965 it was thought that the same side of Mercury constantly faced the Sun",
    "Thirteen times a century Mercury can be observed from the Earth passing across the Sun's face",
    "Mercury is the second densest planet"
  ],
  venus: [
    "A day on Venus lasts longer than a year",
    "Venus rotates in the opposite direction",
    "Pressure felt on Venus’ surface is equivalent to that deep beneath the sea on Earth",
    "The same side of Venus always faces the Earth when at their closest (possibly due to the Earth’s gravitational influence)",
    "Venus doesn’t have any moons, and we aren’t sure why"
  ],
  earth: [
    "Earth is the densest planet",
    "Earth’s rotation is gradually slowing",
    "The Moon is the largest satellite in the solar system relative to the size of its planet"
  ],
  moon: [
    "The Moon is the second densest satellite",
    "The Moon has quakes - not called earthquakes but moonquakes",
    "The Moon is drifting away from the Earth",
    "During totality, the moon blocks out the sun so precisely, that only the sun's corona (outer atmosphere) is visible. There is no reason this effect should happen with the precision it does"
  ],
  mars: [
    "Mars is the second smallest planet in the solar system",
    "Mars and Earth have approximately the same total land area (because of Earth's water)",
    "One day Mars will have a ring, Mars’ largest moon Phobos will be torn apart by gravitational forces",
    "Sunsets on Mars are blue"
  ],
  jupiter: [
    "Jupiter is two and a half times more massive than all the other planets in the solar system combined",
    "Jupiter has the shortest day of all the planets",
    "Jupiter's Great Red Spot is red due to an unknown chemical composition"
  ],
  saturn: [
    "Saturn is the most distant planet that can be seen with the naked eye",
    "Saturn is the flattest planet due to its low density and fast rotation",
    "Saturn has 274 confirmed moons, more than all the other planets combined"
  ],
  uranus: [
    "Uranus is the first planet discovered with the use of a telescope",
    "Uranus has an axial tilt of 98 degrees. It is often described as “rolling around the Sun on its side.”",
    "Uranus hits the coldest temperatures of any planet",
    "Only one spacecraft has flown by Uranus"
  ],
  neptune: [
    "Neptune was first observed in 1846. Its position was first determined using mathematical predictions",
    "Only one spacecraft has flown by Neptune",
    "Neptune has supersonic winds"
  ],
  pluto: [
    "Pluto had not completed a full orbit around the Sun since its discovery before it was reclassified as not a planet",
    "Pluto significantly impacted the definition of a planet",
    "Pluto has five known moons",
    "Pluto is usually farther away from the Sun than Neptune, but sometimes it comes closer"
  ],
  leo: [
    "This satellite flies as high as the International Space Station and sees about 16 sunrises a day",
    "Low orbits lie only about 400 km up. Drawn to scale, that is a thin line above the ground"
  ],
  l1: ["L1 lies between Earth and the Sun. The SOHO observatory has watched the Sun from there since 1996"],
  l2: ["L2 is home to the James Webb Space Telescope, which keeps the Sun, Earth and Moon behind its shield"],
  l3: ["L3 is hidden behind the Sun. No spacecraft has ever been stationed there"],
  l4: ["L4 runs 60 degrees ahead of Earth. It is stable, and at least two asteroids share it"],
  l5: ["L5 trails Earth by 60 degrees. A craft there sees solar storms days before they turn towards Earth"],
  rocket: [
    "A Mars launch window opens roughly every 26 months",
    "The rocket coasts for almost the whole trip and only fires briefly to correct its course"
  ]
};

export function randomFact(key: string): string {
  const facts = FACTS[key];
  return facts ? facts[Math.floor(Math.random() * facts.length)] : '';
}
