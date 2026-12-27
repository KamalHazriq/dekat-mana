import {
  AttributionControl, LngLatBounds, Map as MapLibre, Marker, setWorkerUrl,
  type ExpressionSpecification, type GeoJSONSource, type MapGeoJSONFeature,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { GeoJSON as Geo, Point as GeoPoint } from 'geojson'
import { memo, useEffect, useRef, useState } from 'react'
import { headingNow, onHeading } from '../hooks/useCompass'
import { distance, type Point } from '../lib/geo'
import { sortOf, type Sort } from '../lib/kinds'
import type { Colour } from '../lib/theme'
import { hasLocation, type Place } from '../lib/places'
import { INKS, mapStyle } from './style'

setWorkerUrl(workerUrl)

export interface MapProps {
  dark: boolean
  colour: Colour
  places: Place[]
  /** What the tag of a place says, for those that get one: its minutes as in the list, or their own stars. The first ones win where there is no room. */
  tags: Record<string, string>
  /** Shows all the places at once, not only the nearest few. */
  wide: boolean
  /** Where distances are measured from. */
  me: (Point & { accuracy: number }) | null
  /** An old position, or an area chosen by hand. */
  rough: boolean
  /** Whether the dot shows which way the phone points. */
  compass: boolean
  picked: Place | null
  route: [number, number][] | null
  /** Changes when the view should go back to the person and their nearest places. */
  frame: string
  /** Pixels hidden behind the panel. */
  covered: () => { top: number; right: number; bottom: number; left: number }
  onPick: (id: string) => void
  onFail: () => void
}

/** The page's own colours, so a pin and the word beside it in the list never differ. */
const paint = () => {
  const page = getComputedStyle(document.documentElement)
  const of = (name: string) => page.getPropertyValue(`--c-${name}`).trim()
  return { food: of('food'), cafe: of('cafe'), activity: of('activity'), date: of('date'), ring: of('ring'), glyph: of('on-kind'), case: of('case'), me: of('me'), go: of('go'), goInk: of('go-ink') }
}
const inksOf = (p: MapProps) => INKS[p.colour][p.dark ? 'dark' : 'light']
const SORTS: Sort[] = ['food', 'cafe', 'activity', 'date']
const RATIO = 3

/** A price tag with a point under it. The middle stretches to fit what it says. */
async function drawTag(fill: string, ring: string): Promise<ImageData> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${40 * RATIO}" height="${36 * RATIO}" viewBox="0 0 40 36"><path d="M9 3h22a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-6.5L20 32.5 15.5 27H9a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6Z" fill="${fill}" stroke="${ring}" stroke-width="2.4" stroke-linejoin="round"/></svg>`
  const img = new Image()
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  await img.decode()
  const c = document.createElement('canvas')
  c.width = 40 * RATIO
  c.height = 36 * RATIO
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0, c.width, c.height)
  return g.getImageData(0, 0, c.width, c.height)
}
const px = (...n: number[]) => n.map((x) => x * RATIO)
const FIT = { pixelRatio: RATIO, stretchX: [px(10, 14), px(26, 30)] as [number, number][], stretchY: [px(12, 18)] as [number, number][], content: px(8, 5, 32, 25) as [number, number, number, number] }

const features = (places: Place[], tags: Record<string, string> = {}, rank = Object.keys(tags)) => ({
  type: 'FeatureCollection' as const,
  features: places.filter(hasLocation).map((p) => ({
    type: 'Feature' as const,
    geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
    properties: { id: p.ids[0], name: p.name.length > 44 ? `${p.name.slice(0, 42).trimEnd()}…` : p.name, sort: sortOf(p), been: p.visited, tag: tags[p.ids[0]] ?? '', order: (rank.indexOf(p.ids[0]) + 1000) % 1000 },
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

export default memo(function MapView(props: MapProps) {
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
        style: mapStyle(inksOf(latest.current)),
        center: latest.current.me ? [latest.current.me.lng, latest.current.me.lat] : [101.66, 3.09],
        zoom: latest.current.me ? 12.5 : 9.5,
        minZoom: 4,
        maxZoom: 19,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        // Names appear at once. Fading each one in would draw the whole map again for every step of it.
        fadeDuration: 0,
        // An iPhone has three dots to a point. Drawing two of them looks the same on a map, and is less than half the work.
        pixelRatio: Math.min(window.devicePixelRatio, 2),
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
      const c = paint()
      const drawn = await Promise.all([...SORTS.map((x) => drawTag(c[x], c.ring)), drawTag(c.go, c.case)])
      if (map.current !== m || m.getSource('places')) return
      ;[...SORTS, 'go'].forEach((x, i) => m.addImage(`tag-${x}`, drawn[i], FIT))
      const ink = inksOf(latest.current)
      const colour: ExpressionSpecification = ['match', ['get', 'sort'], 'food', c.food, 'cafe', c.cafe, 'activity', c.activity, c.date]
      const tagged: ExpressionSpecification = ['!=', ['get', 'tag'], '']
      m.addSource('halo', { type: 'geojson', data: NOTHING })
      m.addSource('route', { type: 'geojson', data: NOTHING })
      m.addSource('places', { type: 'geojson', data: NOTHING })
      m.addSource('picked', { type: 'geojson', data: NOTHING })
      m.addLayer({ id: 'halo', type: 'fill', source: 'halo', paint: { 'fill-color': c.me, 'fill-opacity': 0.12 } })
      m.addLayer({ id: 'route-case', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.case, 'line-width': 9 } })
      m.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': c.go, 'line-width': 5.5 } })
      m.addLayer({
        id: 'place', type: 'circle', source: 'places',
        paint: {
          'circle-color': colour, 'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3.2, 13, 5.5, 16, 8],
          'circle-stroke-color': c.ring, 'circle-stroke-width': 1.6, 'circle-opacity': ['case', ['get', 'been'], 0.45, 1],
        },
      })
      m.addLayer({
        id: 'place-name', type: 'symbol', source: 'places', filter: ['!', tagged], minzoom: 14.2,
        layout: {
          'text-field': ['get', 'name'], 'text-font': BOLD_FONT, 'text-size': 11.5, 'text-max-width': 9,
          'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.95, 'text-justify': 'auto',
        },
        paint: { 'text-color': ink.text, 'text-halo-color': ink.halo, 'text-halo-width': 1.8 },
      })
      // Where tags would run into each other the first one given keeps its own, and the other place is still a dot.
      const tagLayout = {
        'icon-text-fit': 'both',
        'text-font': BOLD_FONT, 'text-offset': [0, -1.62], 'icon-text-fit-padding': [0, 1, 0, 1],
      } as const
      m.addLayer({
        id: 'tag-name', type: 'symbol', source: 'places', filter: tagged, minzoom: 12,
        layout: {
          'text-field': ['get', 'name'], 'text-font': BOLD_FONT, 'text-size': 12, 'text-max-width': 9, 'text-anchor': 'top', 'text-offset': [0, 0.55], 'symbol-sort-key': ['get', 'order'],
        },
        paint: { 'text-color': ink.text, 'text-halo-color': ink.halo, 'text-halo-width': 1.8 },
      })
      m.addLayer({
        id: 'tag', type: 'symbol', source: 'places', filter: tagged,
        layout: { ...tagLayout, 'icon-image': ['concat', 'tag-', ['get', 'sort']], 'text-field': ['get', 'tag'], 'text-size': 14, 'text-offset': [0, -1.98], 'symbol-sort-key': ['get', 'order'] } as never,
        paint: { 'text-color': c.glyph },
      })
      m.addLayer({
        id: 'picked', type: 'symbol', source: 'picked',
        layout: { ...tagLayout, 'icon-image': 'tag-go', 'text-field': ['case', tagged, ['get', 'tag'], ['get', 'name']], 'text-size': 16, 'text-max-width': 30, 'icon-allow-overlap': true, 'text-allow-overlap': true } as never,
        paint: { 'text-color': c.goInk },
      })
      setReady((n) => n + 1)
    }
    m.on('style.load', () => void dress())
    m.on('click', (e) => {
      const near: [[number, number], [number, number]] = [[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]]
      if (!m.getLayer('place')) return
      const hits = m.queryRenderedFeatures(near, { layers: ['picked', 'tag', 'place'] })
      const to = (f: MapGeoJSONFeature) => {
        const [lng, lat] = (f.geometry as GeoPoint).coordinates
        const p = m.project([lng, lat])
        // A tag stands above the spot it marks.
        return Math.hypot(p.x - e.point.x, p.y - (f.layer.id === 'place' ? 0 : 18) - e.point.y)
      }
      const hit = hits.sort((a, b) => to(a) - to(b))[0]
      if (!hit) return
      latest.current.onPick(String(hit.properties.id))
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

  // The first style is drawn when the map is made; after that, only a change of colours redraws it.
  const inks = inksOf(props)
  const drawn = useRef(inks)
  useEffect(() => {
    if (drawn.current === inks) return
    drawn.current = inks
    map.current?.setStyle(mapStyle(inks), { diff: false })
  }, [inks])

  const fill = (id: string, data: Geo) => {
    void (map.current?.getSource(id) as GeoJSONSource | undefined)?.setData(data)
  }

  useEffect(() => fill('places', features(props.picked ? props.places.filter((p) => p !== props.picked) : props.places, props.picked ? {} : props.tags)), [ready, props.places, props.tags, props.picked])
  useEffect(() => fill('picked', features(props.picked ? [props.picked] : [], props.tags)), [ready, props.picked, props.tags])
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
    const on = props.compass && !props.rough
    d.el.toggleAttribute('data-heading', on)
    if (!on) return
    const turn = () => void ((d.el.firstElementChild as HTMLElement).style.rotate = `${headingNow() ?? 0}deg`)
    turn()
    return onHeading(turn)
  }, [props.compass, props.rough])

  // Frame you with your nearest places: at the start, when the starting point jumps, and on request.
  useEffect(() => {
    const m = map.current
    const { me, places, picked } = latest.current
    if (!m || picked) return
    if (!me) {
      // With no starting point, show where most of the places are.
      const at = places.filter(hasLocation)
      if (framed.current || at.length < 3) return
      framed.current = 'all'
      const mid = (ns: number[]) => ns.sort((a, b) => a - b).slice(Math.floor(ns.length * 0.12), Math.ceil(ns.length * 0.88))
      const [lngs, lats] = [mid(at.map((p) => p.lng)), mid(at.map((p) => p.lat))]
      m.fitBounds([[lngs[0], lats[0]], [lngs[lngs.length - 1], lats[lats.length - 1]]], { padding: pad(m, latest.current.covered(), 20, 30), maxZoom: 13, duration: 0 })
      return
    }
    const jump = `${props.frame}|${me.lat.toFixed(2)}|${me.lng.toFixed(2)}`
    if (framed.current === jump) return
    const first = framed.current === '' || framed.current === 'all'
    framed.current = jump
    const near = places.filter(hasLocation).sort((a, b) => distance(me, a) - distance(me, b)).slice(0, props.wide ? undefined : 3)
    const b = new LngLatBounds([me.lng, me.lat], [me.lng, me.lat])
    for (const p of near) if (distance(me, p) < (props.wide ? 60_000 : 15_000)) b.extend([p.lng, p.lat])
    m.fitBounds(b, { padding: pad(m, latest.current.covered(), 34, 62), maxZoom: 15.2, duration: first ? 0 : 700 })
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
    const t = setTimeout(() => m.fitBounds(b, { padding: pad(m, covered(), 40, 44), maxZoom: 16, duration: 650 }), 60)
    return () => clearTimeout(t)
  }, [props.picked?.ids[0], props.picked?.lat, props.picked?.lng, props.route])

  // The library sets its own position on this box, so its size is given directly.
  return <div ref={box} className="size-full" aria-label="Map of your places" role="region" />
})

const BOLD_FONT = ['Noto Sans Bold']
/** Extra room at the top keeps things clear of the map's credits. */
/** Room left around what is framed. A small screen has little to spare, so it gets less. */
function pad(m: MapLibre, c: ReturnType<MapProps['covered']>, by: number, top: number) {
  const k = Math.min(1, Math.max(0.25, (m.getContainer().clientHeight - c.top - c.bottom) / 300))
  // A tag is as tall on a small map as on a large one.
  return { top: c.top + by * k + Math.max(Math.min(top, 38), top * k), right: c.right + by + 14, bottom: c.bottom + by * k, left: c.left + by + 14 }
}
