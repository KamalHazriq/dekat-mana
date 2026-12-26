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
  land: '#f4f0ea', built: '#eee8e0', green: '#d3e5c4', water: '#b3d7e4', building: '#e5ddd3',
  minor: '#ffffff', major: '#ffffff', highway: '#ecd6c3', casing: '#d8cdc1', rail: '#c9bcaf',
  text: '#3a2b24', soft: '#75655a', halo: '#ffffff', waterText: '#35748f', greenText: '#4a7539',
}
export const DARK: Inks = {
  land: '#241b17', built: '#2a201b', green: '#2b3423', water: '#15252d', building: '#31261f',
  minor: '#40322b', major: '#4e3e35', highway: '#6b5446', casing: '#1e1613', rail: '#46372f',
  text: '#eadfd5', soft: '#ac9b8e', halo: '#1e1613', waterText: '#82afc0', greenText: '#a0c28c',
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
