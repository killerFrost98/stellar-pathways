# StellarPathways

## Enchancements
- [x] Refactor classes properly
- [x] Fix mars rocket not reaching mars. Add correction function for rocket
- [x] Add static satellites at lagrange poitns. Shouldnt destabilize.
- [x] Hohmann transfer vs Fast transfer(Lambert’s problem, bang-bang thrust profile).
- [x] Integrate with live nasa api.
- [x] Simulation for gravity assist. Use fluid simulation to find best path from earth to nepture.
- [x] Low earth orbit satellite revolving earth.
- [x] Add pages where you show history of person and/or fields from start to end.
- [x] Add pages where you show how we ended up with current theorem/state. Like how we measured speed of ligh. How we found distances between galaxies. How electro magnetism was invented. How all 4 forces combine to single force.
- [x] Add pages for unsolved mystries. Like dark matter/enery, information paradox, etc.
- [x] https://www.youtube.com/watch?v=Ub86BRzqndA
- [x] How much math is used in computer science like taylor series, fourier transform etc
- [x] Write in detailed blog about cancer
- [x] Replication/Distributed Computing blog and Multithreading/Transactions blog
- [x] Design patterns based on creation patterns, strategy patterns etc
- [x] MCP for solar system (see `mcp/`)
- [x] Blog about godel incompletness theorem
- [x] Blog about interfaces, composition and inheritance https://www.youtube.com/watch?v=hxGOiiR9ZKg&t=9s
- [ ] Blog about different types of rocket: https://www.youtube.com/watch?v=Owji-ukVt9M

## Development
- `npm start` runs the site locally, `npm test` runs the tests in headless Chrome.
- `npm run update-positions` refreshes the starting positions from NASA JPL Horizons. The app moves them forward to today when it loads, so this is only needed occasionally.
- Physics (km, km/s, seconds, J2000 ecliptic) is in `src/app/star-system/solar-system/physics`. Drawing is in `solar-scene.ts`.

## Publishing
ng build --output-path docs --base-href /stellar-pathways/
update 404.html with index.html
replace assets like images with /stellar-pathways/assets