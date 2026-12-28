import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import type { Colour } from '../lib/theme'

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

const LIGHT: Inks = {
  land: '#f6efe6', built: '#f0e6d9', green: '#c0e0a8', water: '#94cfe8', building: '#e5ddd3',
  minor: '#ffffff', major: '#ffffff', highway: '#fbdcbd', casing: '#d8cdc1', rail: '#c9bcaf',
  text: '#3a2b24', soft: '#6c5c51', halo: '#ffffff', waterText: '#256a86', greenText: '#3f6b2f',
}
const DARK: Inks = {
  land: '#241b17', built: '#2a201b', green: '#283c20', water: '#123445', building: '#31261f',
  minor: '#40322b', major: '#463830', highway: '#5a4335', casing: '#1e1613', rail: '#46372f',
  text: '#eadfd5', soft: '#b5a497', halo: '#1e1613', waterText: '#8fc4d8', greenText: '#a8cd92',
}
/** The colours show through the glass, so each choice has land of its own. */
export const INKS: Record<Colour, { light: Inks; dark: Inks }> = {
  red: { light: LIGHT, dark: DARK },
  blue: {
    light: { ...LIGHT, land: '#e2f0f8', built: '#d5e8f3', green: '#a5dfae', water: '#74c5f3', building: '#c6dbe8', highway: '#ffdf9f', casing: '#b3cbd9', rail: '#a5bccb', text: '#0f3a55', soft: '#456172', waterText: '#0f5f88', greenText: '#256b3b' },
    dark: { land: '#0c1d38', built: '#112646', green: '#0f4a3b', water: '#0a3f74', building: '#1b3156', minor: '#2a4570', major: '#375a8c', highway: '#4a648f', casing: '#081426', rail: '#2c4a78', text: '#e3eef8', soft: '#a9bfd6', halo: '#081426', waterText: '#8fd0f5', greenText: '#8fd8ab' },
  },
  green: {
    light: { ...LIGHT, land: '#f1f5ec', built: '#e6eddd', green: '#b7e0a5', water: '#9fd6e8', building: '#dde5d3', highway: '#fae6b4', casing: '#cbd6c0', rail: '#b9c6ae', text: '#17301f', soft: '#54685a', greenText: '#2c6b3a' },
    dark: { land: '#14201a', built: '#192720', green: '#1f4a2c', water: '#123c4a', building: '#22332a', minor: '#2f4338', major: '#3c5547', highway: '#4c5b45', casing: '#0d1611', rail: '#33493d', text: '#e6f2e8', soft: '#a9beae', halo: '#0d1611', waterText: '#8fc8dc', greenText: '#93d6a6' },
  },
  pink: {
    light: { ...LIGHT, land: '#f9eff2', built: '#f3e3e9', green: '#c5e2b4', water: '#a4d3ee', building: '#ead8df', highway: '#fbdac6', casing: '#e0cbd4', rail: '#cfb9c3', text: '#3a1a28', soft: '#745763' },
    dark: { land: '#241620', built: '#2b1b27', green: '#2c4429', water: '#173a56', building: '#352230', minor: '#452f3f', major: '#553b4d', highway: '#614150', casing: '#170d14', rail: '#4a3344', text: '#f2e2ea', soft: '#c0a5b3', halo: '#170d14', waterText: '#93c2e2', greenText: '#a8cd92' },
  },
  black: {
    light: { ...LIGHT, land: '#f1f0ee', built: '#e8e6e3', green: '#cfe0c0', water: '#abcfdf', building: '#dedbd7', highway: '#f4e4bd', casing: '#cfcbc6', rail: '#bdb8b2', text: '#262321', soft: '#625c57' },
    dark: { land: '#1b1a19', built: '#21201e', green: '#2a3825', water: '#1b3440', building: '#2b2927', minor: '#383532', major: '#47433f', highway: '#524c44', casing: '#111010', rail: '#3d3a37', text: '#ebe7e3', soft: '#aca59f', halo: '#111010', waterText: '#8fbccc', greenText: '#a3c192' },
  },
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
    road('highway', ['motorway', 'trunk'], c.highway, wide(5, 0.7, 12, 2.8, 18, 26), 5),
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
