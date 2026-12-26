import {
  AttributionControl, LngLatBounds, Map as MapLibre, Marker, setWorkerUrl,
  type ExpressionSpecification, type GeoJSONSource, type MapGeoJSONFeature,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { GeoJSON as Geo, Point as GeoPoint } from 'geojson'
import { useEffect, useRef, useState } from 'react'
import { distance, type Point } from '../lib/geo'
import { hasLocation, kindOf, type Place } from '../lib/places'
import { DARK, LIGHT, mapStyle } from './style'

setWorkerUrl(workerUrl)

export interface MapProps {
  dark: boolean
  places: Place[]
  /** Where distances are measured from. */
  me: (Point & { accuracy: number }) | null
  /** An old position, or an area chosen by hand. */
  rough: boolean
  heading: number | null
  picked: Place | null
  route: [number, number][] | null
  /** Changes when the view should go back to the person and their nearest places. */
  frame: string
  /** Pixels hidden behind the panel. */
  covered: () => { top: number; right: number; bottom: number; left: number }
  onPick: (id: string) => void
  onFail: () => void
}

type Sort = 'food' | 'cafe' | 'activity'
const sortOf = (p: Place): Sort => (kindOf(p) === 'activity' ? 'activity' : p.category === 'cafe' ? 'cafe' : 'food')
const PIN = {
  light: { food: '#d2452a', cafe: '#8a5230', activity: '#5b4bc4', ring: '#ffffff', glyph: '#ffffff', group: '#10231c', groupText: '#ffffff', route: '#0b6b4f', routeCase: '#ffffff', me: '#1a73e8' },
  dark: { food: '#ff8a6c', cafe: '#e2b07e', activity: '#b3a8ff', ring: '#13231d', glyph: '#13231d', group: '#edf5f0', groupText: '#13231d', route: '#6fddb0', routeCase: '#0c1a15', me: '#5aa2ff' },
}
/** Lucide's utensils, coffee and ticket. */
const GLYPH: Record<Sort, string> = {
  food: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  cafe: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  activity: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
}
const RATIO = 3

async function drawPin(fill: string, ring: string, glyph: string, sort: Sort): Promise<ImageData> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${36 * RATIO}" height="${36 * RATIO}" viewBox="0 0 36 36"><circle cx="18" cy="18.6" r="15.6" fill="#000" opacity=".16"/><circle cx="18" cy="18" r="15" fill="${ring}"/><circle cx="18" cy="18" r="12.8" fill="${fill}"/><g transform="translate(10.4 10.4) scale(.633)" fill="none" stroke="${glyph}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${GLYPH[sort]}</g></svg>`
  const img = new Image()
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  await img.decode()
  const c = document.createElement('canvas')
  c.width = c.height = 36 * RATIO
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0, c.width, c.height)
  return g.getImageData(0, 0, c.width, c.height)
}

const features = (places: Place[]) => ({
  type: 'FeatureCollection' as const,
  features: places.filter(hasLocation).map((p) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
    properties: { id: p.ids[0], name: p.name, sort: sortOf(p), been: p.visited },
  })),
})

const lineOf = (line: [number, number][] | null) => ({
  type: 'FeatureCollection' as const,
  features: line ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: line } }] : [],
})

/** A circle of real metres, for how sure the phone is about the position. */
function halo(p: Point, metres: number) {
  const pts: [number, number][] = []
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * 2 * Math.PI
    pts.push([p.lng + (metres * Math.cos(a)) / (111_320 * Math.cos((p.lat * Math.PI) / 180)), p.lat + (metres * Math.sin(a)) / 110_540])
  }
  return { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [pts] } }] }
}
const NOTHING = { type: 'FeatureCollection' as const, features: [] }

export default function MapView(props: MapProps) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibre | null>(null)
  const dot = useRef<{ marker: Marker; el: HTMLDivElement } | null>(null)
  const latest = useRef(props)
  latest.current = props
  /** Goes up when a style has been drawn and its sources can be filled. */
  const [ready, setReady] = useState(0)
  const framed = useRef('')

  useEffect(() => {
    let m: MapLibre
    try {
      m = new MapLibre({
        container: box.current!,
        style: mapStyle(latest.current.dark ? DARK : LIGHT),
        center: latest.current.me ? [latest.current.me.lng, latest.current.me.lat] : [101.66, 3.09],
        zoom: latest.current.me ? 12.5 : 9.5,
        minZoom: 4,
        maxZoom: 19,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        fadeDuration: 120,
      })
    } catch {
      latest.current.onFail()
      return
    }
    map.current = m
    m.touchZoomRotate.disableRotation()
    m.addControl(new AttributionControl({ compact: true }), 'top-right')
    if (import.meta.env.DEV || location.hostname === 'localhost') Object.assign(window, { dekatMap: m })

    const dress = async () => {
      const night = latest.current.dark
      const c = night ? PIN.dark : PIN.light
      const sorts: Sort[] = ['food', 'cafe', 'activity']
      const drawn = await Promise.all(sorts.map((s) => drawPin(c[s], c.ring, c.glyph, s)))
      if (map.current !== m || m.getSource('places')) return
      sorts.forEach((s, i) => m.addImage(s, drawn[i], { pixelRatio: RATIO }))
      const ink = night ? DARK : LIGHT
      const byId: ExpressionSpecification = ['get', 'sort']
      m.addSource('halo', { type: 'geojson', data: NOTHING })
      m.addSource('route', { type: 'geojson', data: NOTHING })
      m.addSource('places', { type: 'geojson', data: NOTHING, cluster: true, clusterRadius: 24, clusterMaxZoom: 12 })
      m.addSource('picked', { type: 'geojson', data: NOTHING })
      m.addLayer({ id: 'halo', type: 'fill', source: 'halo', paint: { 'fill-color': c.me, 'fill-opacity': 0.12 } })
      m.addLayer({ id: 'route-case', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.routeCase, 'line-width': 9 } })
      m.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.route, 'line-width': 5 } })
      m.addLayer({
        id: 'group', type: 'circle', source: 'places', filter: ['has', 'point_count'],
        paint: { 'circle-color': c.group, 'circle-radius': ['step', ['get', 'point_count'], 15, 10, 19, 30, 23], 'circle-stroke-color': c.ring, 'circle-stroke-width': 2.5 },
      })
      m.addLayer({
        id: 'group-count', type: 'symbol', source: 'places', filter: ['has', 'point_count'],
        layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': BOLD_FONT, 'text-size': 13, 'text-allow-overlap': true },
        paint: { 'text-color': c.groupText },
      })
      m.addLayer({
        id: 'place', type: 'symbol', source: 'places', filter: ['!', ['has', 'point_count']],
        layout: {
          'icon-image': byId, 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.72, 15, 1], 'icon-allow-overlap': true, 'icon-ignore-placement': true,
          'text-field': ['step', ['zoom'], '', 12.4, ['get', 'name']], 'text-font': BOLD_FONT, 'text-size': 12, 'text-max-width': 9,
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.5, 'text-justify': 'auto', 'text-optional': true,
        },
        paint: { 'text-color': ink.text, 'text-halo-color': ink.halo, 'text-halo-width': 1.8, 'icon-opacity': ['case', ['get', 'been'], 0.5, 1] },
      })
      m.addLayer({
        id: 'picked', type: 'symbol', source: 'picked',
        layout: { 'icon-image': byId, 'icon-size': 1.45, 'icon-allow-overlap': true },
      })
      setReady((n) => n + 1)
    }
    m.on('style.load', () => void dress())
    m.on('click', (e) => {
      const near: [[number, number], [number, number]] = [[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]]
      if (!m.getLayer('place')) return
      const hits = m.queryRenderedFeatures(near, { layers: ['picked', 'place', 'group'] })
      const to = (f: MapGeoJSONFeature) => {
        const [lng, lat] = (f.geometry as GeoPoint).coordinates
        const p = m.project([lng, lat])
        return Math.hypot(p.x - e.point.x, p.y - e.point.y)
      }
      const hit = hits.sort((a, b) => to(a) - to(b))[0]
      if (!hit) return
      if (hit.properties.cluster) {
        const at = (hit.geometry as GeoPoint).coordinates as [number, number]
        void (m.getSource('places') as GeoJSONSource).getClusterExpansionZoom(hit.properties.cluster_id as number)
          .then((zoom) => m.easeTo({ center: at, zoom: zoom + 0.4, padding: latest.current.covered() }))
      } else latest.current.onPick(String(hit.properties.id))
    })
    const el = document.createElement('div')
    el.className = 'me'
    el.innerHTML = '<b></b><i></i>'
    dot.current = { marker: new Marker({ element: el }), el }
    return () => {
      map.current = null
      dot.current = null
      m.remove()
    }
  }, [])

  // The first style is drawn when the map is made; after that, only a change of theme redraws it.
  const drawn = useRef(props.dark)
  useEffect(() => {
    if (drawn.current === props.dark) return
    drawn.current = props.dark
    map.current?.setStyle(mapStyle(props.dark ? DARK : LIGHT), { diff: false })
  }, [props.dark])

  const fill = (id: string, data: Geo) => {
    void (map.current?.getSource(id) as GeoJSONSource | undefined)?.setData(data)
  }

  useEffect(() => fill('places', features(props.places)), [ready, props.places])
  useEffect(() => fill('picked', features(props.picked ? [props.picked] : [])), [ready, props.picked])
  useEffect(() => fill('route', lineOf(props.route)), [ready, props.route])
  useEffect(() => {
    fill('halo', props.me && !props.rough && props.me.accuracy > 25 ? halo(props.me, props.me.accuracy) : NOTHING)
  }, [ready, props.me, props.rough])

  useEffect(() => {
    const d = dot.current
    if (!d || !map.current) return
    if (!props.me) {
      d.marker.remove()
      return
    }
    d.marker.setLngLat([props.me.lng, props.me.lat]).addTo(map.current)
    d.el.toggleAttribute('data-old', props.rough)
  }, [props.me, props.rough])
  useEffect(() => {
    const d = dot.current
    if (!d) return
    d.el.toggleAttribute('data-heading', props.heading !== null && !props.rough)
    if (props.heading !== null) (d.el.firstElementChild as HTMLElement).style.rotate = `${props.heading}deg`
  }, [props.heading, props.rough])

  // Frame you with your nearest places: at the start, when the starting point jumps, and on request.
  useEffect(() => {
    const m = map.current
    const { me, places, picked } = latest.current
    if (!m || !me || picked) return
    const jump = `${props.frame}|${me.lat.toFixed(2)}|${me.lng.toFixed(2)}`
    if (framed.current === jump) return
    const first = framed.current === ''
    framed.current = jump
    const near = places.filter(hasLocation).sort((a, b) => distance(me, a) - distance(me, b)).slice(0, 3)
    const b = new LngLatBounds([me.lng, me.lat], [me.lng, me.lat])
    for (const p of near) if (distance(me, p) < 15_000) b.extend([p.lng, p.lat])
    m.fitBounds(b, { padding: pad(latest.current.covered(), 34, 30), maxZoom: 15.2, duration: first ? 0 : 700 })
  }, [props.frame, props.me, props.places, props.picked])

  // A chosen place is framed together with the way there.
  useEffect(() => {
    const m = map.current
    const { me, picked, route, covered } = latest.current
    if (!m || !picked || !hasLocation(picked)) return
    const b = new LngLatBounds([picked.lng, picked.lat], [picked.lng, picked.lat])
    if (me && distance(me, picked) < 60_000) b.extend([me.lng, me.lat])
    route?.forEach((p) => b.extend(p))
    // Waits for the panel to settle, so its height is right.
    const t = setTimeout(() => m.fitBounds(b, { padding: pad(covered(), 40, 30), maxZoom: 16, duration: 650 }), 60)
    return () => clearTimeout(t)
  }, [props.picked?.ids[0], props.picked?.lat, props.picked?.lng, props.route])

  // The library sets its own position on this box, so its size is given directly.
  return <div ref={box} className="size-full" aria-label="Map of your places" role="region" />
}

const BOLD_FONT = ['Noto Sans Bold']
/** Extra room at the top keeps things clear of the map's credits. */
const pad = (c: ReturnType<MapProps['covered']>, by: number, top: number) => ({ top: c.top + by + top, right: c.right + by, bottom: c.bottom + by, left: c.left + by })
