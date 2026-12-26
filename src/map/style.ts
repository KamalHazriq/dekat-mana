import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'

/**
 * The app's own map drawing, over free OpenFreeMap tiles. Quiet on purpose, so
 * the saved places are the brightest thing on it.
 */
export interface Inks {
  land: string
  built: string
  green: string
  water: string
  building: string
  minor: string
  major: string
  highway: string
  casing: string
  rail: string
  text: string
  soft: string
  halo: string
  waterText: string
  greenText: string
}

export const LIGHT: Inks = {
  land: '#f1f4ef', built: '#e9eee8', green: '#cfe6cb', water: '#a9d3e6', building: '#e0e6df',
  minor: '#ffffff', major: '#ffffff', highway: '#ffe7b0', casing: '#d3dcd4', rail: '#c3cec6',
  text: '#33483e', soft: '#66796f', halo: '#ffffff', waterText: '#3d7d99', greenText: '#3f7a4d',
}
export const DARK: Inks = {
  land: '#182a23', built: '#1c3029', green: '#1d3f2f', water: '#0c1d26', building: '#22382f',
  minor: '#2b443a', major: '#365247', highway: '#4d7061', casing: '#13231d', rail: '#30483e',
  text: '#d3e2da', soft: '#93aa9e', halo: '#13231d', waterText: '#6fa3ba', greenText: '#7fbf95',
}

const FONT = ['Noto Sans Regular']
const BOLD = ['Noto Sans Bold']
const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]
const wide = (...stops: number[]): ExpressionSpecification => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops] as unknown as ExpressionSpecification
const cls = (...names: string[]): ExpressionSpecification => ['match', ['get', 'class'], names, true, false]

export function mapStyle(c: Inks): StyleSpecification {
  const road = (id: string, names: string[], colour: string, width: ExpressionSpecification, minzoom = 5): LayerSpecification => ({
    id, type: 'line', source: 'omt', 'source-layer': 'transportation', minzoom, filter: cls(...names),
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': colour, 'line-width': width },
  })
  const layers: LayerSpecification[] = [
    { id: 'land', type: 'background', paint: { 'background-color': c.land } },
    { id: 'built', type: 'fill', source: 'omt', 'source-layer': 'landuse', filter: cls('residential', 'commercial', 'industrial', 'retail', 'suburb', 'neighbourhood'), paint: { 'fill-color': c.built } },
    { id: 'green-cover', type: 'fill', source: 'omt', 'source-layer': 'landcover', filter: cls('wood', 'grass', 'wetland'), paint: { 'fill-color': c.green, 'fill-opacity': 0.7 } },
    { id: 'green-park', type: 'fill', source: 'omt', 'source-layer': 'park', paint: { 'fill-color': c.green, 'fill-opacity': 0.8 } },
    { id: 'water', type: 'fill', source: 'omt', 'source-layer': 'water', paint: { 'fill-color': c.water } },
    { id: 'river', type: 'line', source: 'omt', 'source-layer': 'waterway', minzoom: 9, paint: { 'line-color': c.water, 'line-width': wide(9, 0.6, 16, 6) } },
    { id: 'building', type: 'fill', source: 'omt', 'source-layer': 'building', minzoom: 14, paint: { 'fill-color': c.building, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15.5, 1] } },
    road('path', ['path', 'track'], c.minor, wide(14, 0.6, 18, 3), 14),
    road('minor-case', ['minor', 'service'], c.casing, wide(13, 1.4, 18, 18), 13),
    road('main-case', ['secondary', 'tertiary'], c.casing, wide(10, 1.4, 18, 28), 10),
    road('big-case', ['motorway', 'trunk', 'primary'], c.casing, wide(7, 1.4, 12, 5.5, 18, 36), 7),
    road('minor', ['minor', 'service'], c.minor, wide(12, 0.5, 14, 1.8, 18, 15), 12),
    road('main', ['secondary', 'tertiary'], c.major, wide(9, 0.6, 14, 4, 18, 24), 9),
    road('primary', ['primary'], c.major, wide(7, 0.7, 12, 3, 18, 30), 7),
    road('highway', ['motorway', 'trunk'], c.highway, wide(5, 0.7, 12, 3.6, 18, 30), 5),
    road('rail', ['rail', 'transit'], c.rail, wide(10, 0.6, 16, 2.4), 11),
    { id: 'border', type: 'line', source: 'omt', 'source-layer': 'boundary', filter: ['<=', ['get', 'admin_level'], 4], paint: { 'line-color': c.soft, 'line-width': 0.8, 'line-dasharray': [3, 3], 'line-opacity': 0.5 } },
    {
      id: 'road-name', type: 'symbol', source: 'omt', 'source-layer': 'transportation_name', minzoom: 13.5,
      layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': FONT, 'text-size': wide(13, 10, 18, 14) },
      paint: { 'text-color': c.soft, 'text-halo-color': c.halo, 'text-halo-width': 1.4 },
    },
    {
      id: 'water-name', type: 'symbol', source: 'omt', 'source-layer': 'water_name', minzoom: 12,
      layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11, 'text-max-width': 7 },
      paint: { 'text-color': c.waterText, 'text-halo-color': c.halo, 'text-halo-width': 1 },
    },
    {
      id: 'station', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 13.5, filter: cls('railway'),
      layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11, 'text-max-width': 8, 'text-optional': true },
      paint: { 'text-color': c.soft, 'text-halo-color': c.halo, 'text-halo-width': 1.4 },
    },
    {
      id: 'park-name', type: 'symbol', source: 'omt', 'source-layer': 'poi', minzoom: 14.5, filter: ['all', cls('park', 'golf', 'zoo'), ['<=', ['get', 'rank'], 12]],
      layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 11, 'text-max-width': 8 },
      paint: { 'text-color': c.greenText, 'text-halo-color': c.halo, 'text-halo-width': 1.2 },
    },
    {
      id: 'suburb', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 11, maxzoom: 16, filter: cls('suburb', 'neighbourhood', 'quarter', 'village', 'hamlet'),
      layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': wide(11, 11, 15, 14), 'text-max-width': 7, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] },
      paint: { 'text-color': c.soft, 'text-halo-color': c.halo, 'text-halo-width': 1.6 },
    },
    {
      id: 'town', type: 'symbol', source: 'omt', 'source-layer': 'place', minzoom: 5, maxzoom: 14, filter: cls('city', 'town'),
      layout: { 'text-field': NAME, 'text-font': BOLD, 'text-size': wide(6, 11, 13, 17), 'text-max-width': 7, 'symbol-sort-key': ['coalesce', ['get', 'rank'], 99] },
      paint: { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.8 },
    },
  ]
  return {
    version: 8,
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: {
      omt: { type: 'vector', url: 'https://tiles.openfreemap.org/planet', attribution: '© OpenMapTiles © OpenStreetMap' },
    },
    layers,
  }
}
