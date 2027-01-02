import {
  AttributionControl, LngLatBounds, Map as MapLibre, Marker, setWorkerUrl,
  type ExpressionSpecification, type GeoJSONSource, type MapGeoJSONFeature,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { GeoJSON as Geo, Point as GeoPoint } from 'geojson'
import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import type { Price } from '../components/PlaceCard'
import { Sheet } from '../components/ui'
import { headingNow, onHeading } from '../hooks/useCompass'
import { distance, type Point } from '../lib/geo'
import { GLYPH, sortOf, type Sort } from '../lib/kinds'
import { useBack } from '../lib/layers'
import type { Colour } from '../lib/theme'
import { hasLocation, type Place } from '../lib/places'
import { setHot, useHot } from './hot'
import { PinCard } from './PinCard'
import { SpotCard, SpotList } from './SpotCard'
import { sharing } from './spots'
import { INKS, mapStyle } from './style'
import { ALL_FROM, firstZooms, type Tag, type Tags } from './tags'

setWorkerUrl(workerUrl)

export interface MapProps {
  dark: boolean
  colour: Colour
  places: Place[]
  /** What the tag of a place says: its minutes and distance as in the list, or their own stars. The first ones win where there is no room. */
  tags: Tags
  pickedTag: Tag | null
  /** Told once the map has come to rest: what lies on it, and whose tags can be seen, those clear of the panel first. Finding the tags is work, so it is only done when asked. When that leads to a question, it gives back whether an answer came. */
  onSeen: (on: (p: Point) => boolean, tagged: () => string[]) => Promise<boolean> | null
  /** What it takes to get to any place. The same function always, so the map is not redrawn for it. */
  costOf: (p: Place) => Price | null
  /** Shows all the places at once, not only the nearest few. */
  wide: boolean
  /** What the view is made for, when that is not simply whatever is nearest. */
  first?: Place[]
  /** They look at another part of the country: what is there is shown, and not where they are. */
  trip: boolean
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
  /** Filled in with a way to zoom, for the buttons beside the map. */
  zoomer: RefObject<((by: number) => void) | null>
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

/** A price tag with a point under it, or over it for a tag that hangs below its place. The middle stretches to fit what it says. */
async function drawTag(fill: string, ring: string, under = false): Promise<ImageData> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${40 * RATIO}" height="${36 * RATIO}" viewBox="0 0 40 36"><path${under ? ' transform="matrix(1 0 0 -1 0 36)"' : ''} d="M9 3h22a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-6.5L20 32.5 15.5 27H9a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6Z" fill="${fill}" stroke="${ring}" stroke-width="2.4" stroke-linejoin="round"/></svg>`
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
/** The drawing of a kind, small, for in front of the words on a tag. */
async function drawGlyph(sort: Sort, ink: string): Promise<ImageData> {
  const g = GLYPH[sort]
  const size = 14 * RATIO
  const img = new Image()
  img.src = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${g.full ? ink : 'none'}" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${g.d}"/></svg>`)}`
  await img.decode()
  const c = document.createElement('canvas')
  c.width = c.height = size
  const x = c.getContext('2d')!
  x.drawImage(img, 0, 0, size, size)
  return x.getImageData(0, 0, size, size)
}
const px = (...n: number[]) => n.map((x) => x * RATIO)
const FIT = { pixelRatio: RATIO, stretchX: [px(10, 14), px(26, 30)] as [number, number][], stretchY: [px(12, 18)] as [number, number][], content: px(8, 5, 32, 25) as [number, number, number, number] }

const FIT_UNDER = { ...FIT, stretchY: [px(18, 24)] as [number, number][], content: px(8, 11, 32, 31) as [number, number, number, number] }

/** A tag this close to the person would lie under their dot when its place is to the south, so it hangs below its place instead. */
const BESIDE_ME = 400
const cut = (name: string) => (name.length > 44 ? `${name.slice(0, 42).trimEnd()}…` : name)
function features(places: Place[], tags: Tags, me: Point | null, afar = false) {
  const spots = sharing(places)
  const rank = new Map([...tags.keys()].map((id, i) => [id, i]))
  const all = places.filter(hasLocation).map((p) => ({ p, order: rank.get(p.ids[0]) ?? Infinity, under: Boolean(me && p.lat < me.lat && distance(me, p) < BESIDE_ME) })).sort((a, b) => a.order - b.order)
  // Close by, every tag is tried anyway.
  const from = !afar ? [] : firstZooms(all.filter((x) => x.order < Infinity).map(({ p, under }) => ({ lat: p.lat, lng: p.lng, under })))
  return {
    type: 'FeatureCollection' as const,
    features: all.map(({ p, under }, i) => {
      const tag = tags.get(p.ids[0])
      const more = (spots.get(p.ids[0])?.length ?? 1) - 1
      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [p.lng, p.lat] },
        properties: { id: p.ids[0], name: more ? `${cut(p.name)} and ${more} more` : cut(p.name), sort: sortOf(p), been: p.visited, tag: tag?.says ?? '', far: tag?.far ?? '', order: i, from: from[i] ?? ALL_FROM, under },
      }
    }),
  }
}
const NO_TAGS: Tags = new Map()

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
  /** Places that share one spot, once it was tapped. */
  const [group, setGroup] = useState<Place[] | null>(null)
  /** The map has no room for their list, so it opens as a form does. */
  const [tight, setTight] = useState(false)
  const framed = useRef('')
  /** What the tags on the map say, and whether some that cannot be seen should say something else by now. */
  const drawnTags = useRef<Tags>(NO_TAGS)
  const behind = useRef(false)
  /** The map has been far enough away for tags to be thinned out. Working that out can wait until then. */
  const [afar, setAfar] = useState(false)
  /** How often the road service was asked about what is seen since the map last moved, and whether an answer is still to come. */
  const asked = useRef({ times: 0, busy: false })

  useEffect(() => {
    let m: MapLibre
    try {
      m = new MapLibre({
        container: box.current!,
        style: mapStyle(inksOf(latest.current)),
        center: latest.current.me ? [latest.current.me.lng, latest.current.me.lat] : [109.4, 4.1],
        // Nobody knows where they are, so it is all of Malaysia.
        zoom: latest.current.me ? 12.5 : 4.3,
        minZoom: 4,
        maxZoom: 19,
        attributionControl: false,
        locale: { 'Map.Title': 'Map. The arrow keys move it, plus and minus zoom. The list has every place on it' },
        dragRotate: false,
        pitchWithRotate: false,
        // Must stay 0. With any fading the map places its names in bites of 2 ms and draws itself whole after each bite, so the
        // slower the machine, the more often it draws: 19 times instead of 5 when Insights opened on a processor slowed 20 times.
        fadeDuration: 0,
        // An iPhone has three dots to a point. Drawing two of them looks the same on a map, and is less than half the work.
        pixelRatio: Math.min(window.devicePixelRatio, 2),
      })
    } catch {
      latest.current.onFail()
      return
    }
    map.current = m
    latest.current.zoomer.current = (by) => m.easeTo({ zoom: Math.round((m.getZoom() + by) * 2) / 2, duration: 250 })
    m.touchZoomRotate.disableRotation()
    m.addControl(new AttributionControl({ compact: true }), 'top-right')
    if (import.meta.env.DEV || location.hostname === 'localhost') Object.assign(window, { dekatMap: m })

    const distant = () => {
      if (m.getZoom() < ALL_FROM + 0.5) setAfar(true)
    }
    m.on('zoom', distant)
    const dress = async () => {
      const c = paint()
      const drawn = await Promise.all([...SORTS.map((x) => drawTag(c[x], c.ring)), drawTag(c.go, c.case), ...SORTS.map((x) => drawTag(c[x], c.ring, true))])
      const glyphs = await Promise.all(SORTS.map((x) => drawGlyph(x, c.glyph)))
      if (map.current !== m || m.getSource('places')) return
      SORTS.forEach((x, i) => m.addImage(`kind-${x}`, glyphs[i], { pixelRatio: RATIO }))
      distant()
      ;[...SORTS, 'go'].forEach((x, i) => m.addImage(`tag-${x}`, drawn[i], FIT))
      SORTS.forEach((x, i) => m.addImage(`tag-${x}-under`, drawn[SORTS.length + 1 + i], FIT_UNDER))
      m.addImage('room', new ImageData(ROOM * RATIO, ROOM * RATIO), { pixelRatio: RATIO })
      const ink = inksOf(latest.current)
      const colour: ExpressionSpecification = ['match', ['get', 'sort'], 'food', c.food, 'cafe', c.cafe, 'activity', c.activity, c.date]
      const tagged: ExpressionSpecification = ['!=', ['get', 'tag'], '']
      const tried: ExpressionSpecification = ['all', tagged, ['>=', ['zoom'], ['get', 'from']]]
      m.addSource('halo', { type: 'geojson', data: NOTHING })
      m.addSource('route', { type: 'geojson', data: NOTHING })
      m.addSource('places', { type: 'geojson', data: NOTHING })
      m.addSource('picked', { type: 'geojson', data: NOTHING })
      m.addSource('me', { type: 'geojson', data: NOTHING })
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
      const says: ExpressionSpecification = ['case', ['!=', ['get', 'far'], ''], ['format', ['get', 'tag'], {}, '\n', {}, ['get', 'far'], { 'font-scale': 0.8 }], ['format', ['get', 'tag'], {}]]
      // What it is, by its drawing: the colours of food and a cafe look the same to many people.
      const kind: ExpressionSpecification = ['image', ['concat', 'kind-', ['get', 'sort']]]
      const marked: ExpressionSpecification = ['case', ['!=', ['get', 'far'], ''], ['format', kind, {}, ' ', {}, ['get', 'tag'], {}, '\n', {}, ['get', 'far'], { 'font-scale': 0.8 }], ['format', kind, {}, ' ', {}, ['get', 'tag'], {}]]
      // From afar the minutes alone are said, a little smaller, so that more of them fit.
      const saysFromAfar: ExpressionSpecification = ['step', ['zoom'], ['format', kind, {}, ' ', {}, ['get', 'tag'], { 'font-scale': 0.88 }], CLOSE, marked]
      const under = <T,>(yes: T, no: T) => ['case', ['get', 'under'], yes, no]
      // Where tags would run into each other the first one given keeps its own, and the other place is still a dot.
      const tagLayout = {
        'icon-text-fit': 'both',
        'text-font': BOLD_FONT, 'text-line-height': 1.1, 'icon-text-fit-padding': [4, 3, 0, 3],
      }
      m.addLayer({
        id: 'tag-name', type: 'symbol', source: 'places', filter: tried, minzoom: 12,
        layout: {
          'text-field': ['get', 'name'], 'text-font': BOLD_FONT, 'text-size': 12, 'text-max-width': 9, 'text-anchor': under('bottom', 'top'), 'text-offset': under(['literal', [0, -0.55]], ['literal', [0, 0.55]]), 'symbol-sort-key': ['get', 'order'],
        } as never,
        paint: { 'text-color': ink.text, 'text-halo-color': ink.halo, 'text-halo-width': 1.8 },
      })
      m.addLayer({
        id: 'tag', type: 'symbol', source: 'places', filter: tried,
        layout: { ...tagLayout, 'icon-image': ['concat', 'tag-', ['get', 'sort'], under('-under', '')], 'text-field': saysFromAfar, 'text-size': 16, 'text-anchor': under('top', 'bottom'), 'text-offset': under(['literal', [0, 1.15]], ['literal', [0, -1.15]]), 'symbol-sort-key': ['get', 'order'],
          // Smaller letters sit lower on their line.
          'icon-text-fit-padding': ['step', ['zoom'], ['literal', [1, 3, 2, 3]], CLOSE, ['literal', tagLayout['icon-text-fit-padding']]] } as never,
        paint: { 'text-color': c.glyph },
      })
      // Nothing to see: it keeps other tags from ending up under the dot that is you.
      m.addLayer({ id: 'me-room', type: 'symbol', source: 'me', layout: { 'icon-image': 'room', 'icon-allow-overlap': true, 'icon-padding': 0 } })
      m.addLayer({
        id: 'picked', type: 'symbol', source: 'picked',
        layout: { ...tagLayout, 'icon-image': 'tag-go', 'text-anchor': 'bottom', 'text-field': ['case', tagged, says, ['format', ['get', 'name'], {}]], 'text-size': 18, 'text-offset': [0, -0.8], 'text-max-width': 30, 'icon-allow-overlap': true, 'text-allow-overlap': true } as never,
        paint: { 'text-color': c.goInk },
      })
      setReady((n) => n + 1)
    }
    m.on('style.load', () => void dress())
    const under = (at: { x: number; y: number }, slack: number) => {
      if (!m.getLayer('place')) return ''
      const hits = m.queryRenderedFeatures([[at.x - slack, at.y - slack], [at.x + slack, at.y + slack]], { layers: ['picked', 'tag', 'place'] })
      const to = (f: MapGeoJSONFeature) => {
        const [lng, lat] = (f.geometry as GeoPoint).coordinates
        const p = m.project([lng, lat])
        // A tag stands above the spot it marks, or hangs below it.
        return Math.hypot(p.x - at.x, p.y - (f.layer.id === 'place' ? 0 : f.layer.id === 'tag' && f.properties.under ? -30 : 30) - at.y)
      }
      const hit = hits.sort((a, b) => to(a) - to(b))[0]
      return hit ? String(hit.properties.id) : ''
    }
    m.on('click', (e) => {
      const id = under(e.point, 12)
      setGroup(null)
      if (!id) return
      setHot('')
      // One that is open already has its page. The others on its spot are what is meant.
      const open = latest.current.picked
      const all = sharing(latest.current.places).get(id)?.filter((p) => p.ids[0] !== open?.ids[0]) ?? []
      if (all.length > 1) setGroup(all)
      else latest.current.onPick(all[0]?.ids[0] ?? id)
    })
    m.on('movestart', () => setGroup(null))
    if (matchMedia('(hover: hover)').matches) {
      let next = 0
      m.on('mousemove', (e) => {
        cancelAnimationFrame(next)
        next = requestAnimationFrame(() => {
          if (map.current !== m || m.isMoving()) return
          const id = under(e.point, 3)
          m.getCanvas().style.cursor = id ? 'pointer' : ''
          setHot(id)
        })
      })
      // Heard on the way out, before the line in the list hears that the mouse has come in.
      m.getCanvas().addEventListener('pointerout', () => { cancelAnimationFrame(next); setHot('') })
      m.on('movestart', () => setHot(''))
    }
    // Whoever is still looking around is not done yet, so the drives are asked for a moment after the map has stopped.
    let soon: ReturnType<typeof setTimeout> | undefined
    m.on('movestart', () => {
      clearTimeout(soon)
      asked.current = { times: 0, busy: false }
      if (behind.current) refill.current()
    })
    const look = () => {
      clearTimeout(soon)
      const now = asked.current
      if (now.busy || now.times >= QUESTIONS) return
      soon = setTimeout(() => {
        if (map.current !== m || m.isMoving() || !m.getLayer('tag')) return
        const { clientWidth: w, clientHeight: h } = m.getContainer()
        const c = latest.current.covered()
        const bounds = inSight(m)
        const answer = latest.current.onSeen((p) => bounds.contains([p.lng, p.lat]), () => {
          const [open, under]: string[][] = [[], []]
          for (const f of m.queryRenderedFeatures({ layers: ['tag'] })) {
            const at = m.project((f.geometry as GeoPoint).coordinates as [number, number])
            ;(at.x > c.left && at.x < w - c.right && at.y > c.top && at.y < h - c.bottom ? open : under).push(String(f.properties.id))
          }
          return [...new Set([...open, ...under])]
        })
        if (!answer) return
        now.times++
        now.busy = true
        void answer.then((came) => {
          now.busy = false
          // A service that does not answer is left alone until the map moves.
          if (!came) now.times = QUESTIONS
          else if (asked.current === now && map.current === m) look()
        })
      }, REST)
    }
    m.on('idle', look)
    const el = document.createElement('div')
    el.className = 'me'
    el.innerHTML = '<b></b><i></i>'
    dot.current = { marker: new Marker({ element: el }), el }
    return () => {
      clearTimeout(soon)
      latest.current.zoomer.current = null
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

  // About 10 m. Which way a tag hangs does not change with every step.
  const spot = props.me && `${props.me.lat.toFixed(4)},${props.me.lng.toFixed(4)}`
  const tags = props.picked ? NO_TAGS : props.tags
  useEffect(() => { asked.current = { times: 0, busy: false } }, [props.places, spot])
  const refill = useRef(() => {})
  refill.current = () => {
    behind.current = false
    drawnTags.current = tags
    fill('places', features(props.picked ? props.places.filter((p) => p !== props.picked) : props.places, tags, props.me, afar))
  }
  useEffect(() => refill.current(), [ready, props.places, props.picked, spot, afar])
  // Most answers about drives are for places that cannot be seen. Those tags are drawn when the map next moves.
  useEffect(() => {
    if (tags === drawnTags.current) return
    const seen = map.current && inSight(map.current)
    const old = drawnTags.current
    const plain = tags.size === old.size && !props.places.some((p) => {
      const [a, b] = [tags.get(p.ids[0]), old.get(p.ids[0])]
      return (a?.says !== b?.says || a?.far !== b?.far) && (!seen || !a || !b || (hasLocation(p) && seen.contains([p.lng, p.lat])))
    })
    if (plain && !map.current?.isMoving()) behind.current = true
    else refill.current()
  }, [tags])
  useEffect(() => fill('picked', features(props.picked ? [props.picked] : [], props.picked && props.pickedTag ? new Map([[props.picked.ids[0], props.pickedTag]]) : NO_TAGS, null)), [ready, props.picked, props.pickedTag])
  useEffect(() => fill('me', props.me ? { type: 'Point', coordinates: [props.me.lng, props.me.lat] } : NOTHING), [ready, spot])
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
    if (props.trip) {
      const at = places.filter(hasLocation)
      if (framed.current === `trip ${props.frame}` || !at.length) return
      framed.current = `trip ${props.frame}`
      const b = new LngLatBounds([at[0].lng, at[0].lat], [at[0].lng, at[0].lat])
      for (const p of at) b.extend([p.lng, p.lat])
      // It may be a thousand kilometres away, and nobody has to watch the way there.
      m.fitBounds(b, { padding: pad(m, latest.current.covered(), 40, 74), maxZoom: 13, duration: 0 })
      return
    }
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
    const near = (props.first ?? places).filter(hasLocation).sort((a, b) => distance(me, a) - distance(me, b)).slice(0, props.wide ? undefined : m.getContainer().clientWidth > ROOMY ? 8 : 3)
    const b = new LngLatBounds([me.lng, me.lat], [me.lng, me.lat])
    for (const p of near) if (distance(me, p) < (props.wide ? 60_000 : 15_000)) b.extend([p.lng, p.lat])
    m.fitBounds(b, { padding: pad(m, latest.current.covered(), 40, 74), maxZoom: 15.2, duration: first ? 0 : 700 })
  }, [props.frame, props.me, props.places, props.picked, props.trip])

  // A chosen place is framed together with the way there.
  useEffect(() => {
    const m = map.current
    const { me, picked, route, covered } = latest.current
    if (!m || !picked || !hasLocation(picked)) return
    const b = new LngLatBounds([picked.lng, picked.lat], [picked.lng, picked.lat])
    if (me && distance(me, picked) < 60_000) b.extend([me.lng, me.lat])
    route?.forEach((p) => b.extend(p))
    // Waits for the panel to settle, so its height is right.
    const t = setTimeout(() => m.fitBounds(b, { padding: pad(m, covered(), 40, 84), maxZoom: 16, duration: 650 }), 60)
    return () => clearTimeout(t)
  }, [props.picked?.ids[0], props.picked?.lat, props.picked?.lng, props.route])

  // The place under the mouse rises from the map as a card, leaning away from the edges.
  const hotId = useHot()
  const hot = hotId && !props.picked && !group ? props.places.find((p) => p.ids[0] === hotId) : undefined
  const [card] = useState(() => {
    const el = document.createElement('div')
    el.className = 'hot'
    return el
  })
  useEffect(() => {
    const m = map.current
    if (!m || !hot || !hasLocation(hot)) return
    const at = m.project([hot.lng, hot.lat])
    const { clientWidth: w, clientHeight: h } = m.getContainer()
    const left = latest.current.covered().left
    if (at.x < left || at.x > w || at.y < 0 || at.y > h) return
    const side = at.x < left + 130 ? '-left' : at.x > w - 130 ? '-right' : ''
    const up = at.y > 260
    const mark = new Marker({ element: card, anchor: `${up ? 'bottom' : 'top'}${side}` as 'bottom', offset: [side === '-left' ? -20 : side === '-right' ? 20 : 0, up ? -12 : 12] }).setLngLat([hot.lng, hot.lat]).addTo(m)
    return () => void mark.remove()
  }, [hot, card])

  // The list of a spot, over the map and never under the panel.
  const [stand] = useState(() => {
    const el = document.createElement('div')
    el.className = 'hot'
    el.style.pointerEvents = 'auto'
    // What happens on it is not meant for the map.
    for (const x of ['click', 'dblclick', 'mousedown', 'mousemove', 'touchstart', 'touchmove', 'wheel']) el.addEventListener(x, (e) => e.stopPropagation(), { passive: true })
    return el
  })
  useLayoutEffect(() => {
    const m = map.current
    const p = group?.[0]
    // The next one is first tried on the map again.
    if (!m || !p || !hasLocation(p)) return setTight(false)
    const at = m.project([p.lng, p.lat])
    const { clientWidth: w, clientHeight: h } = m.getContainer()
    const c = latest.current.covered()
    // Under the credits, clear of the panel, and beside the round buttons.
    const [top, bottom] = [c.top + CREDITS, h - c.bottom - 8]
    const room = bottom - top < LEAST * parseFloat(getComputedStyle(document.documentElement).fontSize)
    setTight(room)
    if (room) return
    stand.style.setProperty('--most', `${Math.min(360, bottom - top)}px`)
    const mark = new Marker({ element: stand, anchor: 'top' }).setLngLat([p.lng, p.lat]).addTo(m)
    const [wide, tall] = [stand.offsetWidth, stand.offsetHeight]
    // Above the pin, or under it, or over it when neither has the room.
    const y = at.y - 14 - tall >= top ? at.y - 14 - tall : at.y + 14 + tall <= bottom ? at.y + 14 : Math.max(top, bottom - tall)
    const x = Math.max(c.left + 8 + wide / 2, Math.min(w - 68 - wide / 2, at.x))
    mark.setOffset([x - at.x, y - at.y])
    const press = (e: KeyboardEvent) => e.key === 'Escape' && setGroup(null)
    window.addEventListener('keydown', press)
    // The panel pulled over it closes it. At the side it is never in the way, and neither is one that is not seen.
    const pulled = (e: Event) => {
      const [panel, own] = [(e.target as ParentNode).querySelector(':scope:not([inert]) > .sheet-body')?.getBoundingClientRect(), stand.getBoundingClientRect()]
      if (panel && panel.top < own.bottom && panel.left < own.right && panel.right > own.left) setGroup(null)
    }
    document.addEventListener('scroll', pulled, { capture: true, passive: true })
    return () => {
      window.removeEventListener('keydown', press)
      document.removeEventListener('scroll', pulled, { capture: true })
      mark.remove()
    }
  }, [group, stand])
  useEffect(() => setGroup(null), [props.places, props.picked])
  // As a form it takes its own step.
  useBack(group !== null && !tight, () => setGroup(null))

  const choose = (id: string) => {
    setGroup(null)
    props.onPick(id)
  }

  // The library sets its own position on this box, so its size is given directly.
  return (
    <>
      <div ref={box} className="size-full" aria-label="Map of your places" role="region" />
      {hot && createPortal(<PinCard place={hot} price={props.costOf(hot)} />, card)}
      {group && !tight && createPortal(<SpotCard places={group} costOf={props.costOf} onOpen={choose} />, stand)}
      {group && tight && <Sheet title={`${group.length} places here`} onClose={() => setGroup(null)}><SpotList places={group} onOpen={choose} /></Sheet>}
    </>
  )
})

/** What can be seen of the map, and a little more: a tag may reach into it from a place just outside. */
function inSight(m: MapLibre) {
  const { clientWidth: w, clientHeight: h } = m.getContainer()
  return new LngLatBounds(m.unproject([-60, h + 60]), m.unproject([w + 60, -60]))
}
const BOLD_FONT = ['Noto Sans Bold']
/** From this zoom on a tag has its second line. A whole number, because the map lays its words out for whole ones. */
const CLOSE = 13
/** How long the map lies still before the drives to what it shows are asked for. */
const REST = 700
/** One question holds 40 places. A wide map with a long list can show more, so what is left may be asked for twice more. */
const QUESTIONS = 3
/** The map's credits, in its top corner, are this tall with the air around them. */
const CREDITS = 36
/** What the list of a spot needs, in letters: its heading and two places. */
const LEAST = 11
/** The dot that is you, with a little air, in pixels. */
const ROOM = 20
/** A map this wide has room to show more than the three nearest. */
const ROOMY = 1000
/** Extra room at the top keeps things clear of the map's credits. */
/** Room left around what is framed. A small screen has little to spare, so it gets less. */
function pad(m: MapLibre, c: ReturnType<MapProps['covered']>, by: number, top: number) {
  const k = Math.min(1, Math.max(0.25, (m.getContainer().clientHeight - c.top - c.bottom) / 300))
  // A tag is as tall on a small map as on a large one.
  return { top: c.top + by * k + Math.max(Math.min(top, 58), top * k), right: c.right + by + 24, bottom: c.bottom + by * k, left: c.left + by + 14 }
}
