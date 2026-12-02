/**
 * Server-only: lon/lat → SVG coords for the Natural Earth map.
 * Must use the exact same fitExtent window as scripts/generate-world-map.mjs.
 */
import { geoNaturalEarth1 } from "d3-geo";
import { feature } from "topojson-client";
import { MAP_HEIGHT, MAP_WIDTH } from "./world-map-paths";

// world-atlas ships plain TopoJSON; import via require to keep bundler happy.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const world = require("world-atlas/countries-110m.json");

const projection = geoNaturalEarth1().fitExtent(
  [[4, 4], [MAP_WIDTH - 4, MAP_HEIGHT - 4]],
  feature(world, world.objects.land) as never
);

export function projectPoint(lon: number, lat: number): [number, number] {
  const p = projection([lon, lat]);
  return p ? [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10] : [0, 0];
}
