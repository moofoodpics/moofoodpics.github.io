import {useEffect, useMemo, useRef, useState} from 'react';
import type {Map as GLMap, GeoJSONSource} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

export type Pin = {id: string; type: 'food' | 'cafe'; title: string; city: string; place: string; score: number | null; scoreText: string | null; image?: string; coords: [number, number]; approx: boolean; url: string};
type City = {id: string; name: string; center: number[]; zoom: number; n: number};


export default function MapExplorer({pins, cities}: {pins: Pin[]; cities: City[]}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<GLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [cityId, setCityId] = useState('san-francisco');
  const [selected, setSelected] = useState<string | null>(null);
  const [kind, setKind] = useState<'all' | 'food' | 'cafe'>('all');

  useEffect(() => {
    const c = new URLSearchParams(location.search).get('city');
    if (c && cities.some(x => x.id === c)) setCityId(c);
  }, []);

  const shown = useMemo(
    () => pins.filter(p => (cityId === 'all' || p.city === cityId) && (kind === 'all' || p.type === kind)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)),
    [pins, cityId, kind],
  );
  const current = pins.find(p => p.id === selected);

  useEffect(() => {
    let m: GLMap | undefined;
    let cancelled = false;
    import('maplibre-gl').then(L => {
      if (cancelled || !el.current) return;
      L.setWorkerUrl(workerUrl);
      m = new L.Map({container: el.current, style: '/atlas-style.json', center: [-122.435, 37.777], zoom: 12, attributionControl: false});
      map.current = m;
      m.addControl(new L.NavigationControl({showCompass: false}), 'top-right');
      m.addControl(new L.AttributionControl({compact: true}), 'bottom-right');
      m.on('load', () => {
        m!.addSource('pins', {type: 'geojson', data: {type: 'FeatureCollection', features: []}, cluster: true, clusterMaxZoom: 13, clusterRadius: 40});
        m!.addLayer({id: 'clusters', type: 'circle', source: 'pins', filter: ['has', 'point_count'], paint: {'circle-color': '#1c1a16', 'circle-radius': 16, 'circle-stroke-color': '#f2ede3', 'circle-stroke-width': 1}});
        m!.addLayer({id: 'cluster-n', type: 'symbol', source: 'pins', filter: ['has', 'point_count'], layout: {'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12}, paint: {'text-color': '#f2ede3'}});
        m!.addLayer({id: 'pin', type: 'circle', source: 'pins', filter: ['!', ['has', 'point_count']], paint: {'circle-radius': ['case', ['boolean', ['feature-state', 'sel'], false], 9, 6.5], 'circle-color': '#b4532f', 'circle-stroke-color': '#f2ede3', 'circle-stroke-width': 1.5}});
        m!.addLayer({id: 'pin-label', type: 'symbol', source: 'pins', filter: ['!', ['has', 'point_count']], minzoom: 12.5, layout: {'text-field': ['get', 'label'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-anchor': 'left', 'text-offset': [0.9, 0], 'text-optional': true}, paint: {'text-color': '#1c1a16', 'text-halo-color': '#f2ede3', 'text-halo-width': 2}});
        m!.on('click', 'pin', e => { const id = e.features?.[0]?.properties?.id; if (id) setSelected(String(id)); });
        m!.on('click', 'clusters', async e => {
          const f = e.features?.[0];
          if (!f || f.geometry.type !== 'Point') return;
          const z = await (m!.getSource('pins') as GeoJSONSource).getClusterExpansionZoom(Number(f.properties?.cluster_id));
          m!.easeTo({center: f.geometry.coordinates as [number, number], zoom: z});
        });
        for (const l of ['pin', 'clusters']) {
          m!.on('mouseenter', l, () => (m!.getCanvas().style.cursor = 'pointer'));
          m!.on('mouseleave', l, () => (m!.getCanvas().style.cursor = ''));
        }
        setReady(true);
      });
    });
    return () => { cancelled = true; m?.remove(); };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    (m.getSource('pins') as GeoJSONSource).setData({
      type: 'FeatureCollection',
      features: shown.map(p => ({type: 'Feature', properties: {id: p.id, label: p.scoreText ? `${p.title}  ${p.scoreText}` : p.title}, geometry: {type: 'Point', coordinates: [p.coords[1], p.coords[0]]}})),
    });
    // Frame the city itself so one stray pin doesn't zoom the map out to the whole region.
    const c = cities.find(x => x.id === cityId);
    const all = shown.map(p => [p.coords[1], p.coords[0]]);
    const near = c ? all.filter(p => Math.abs(p[0] - c.center[0]) < 0.12 && Math.abs(p[1] - c.center[1]) < 0.1) : all;
    const pts = near.length ? near : all;
    if (cityId === 'all' || !pts.length) m.flyTo({center: [-40, 30], zoom: 1.6});
    else if (pts.length === 1) m.flyTo({center: pts[0] as [number, number], zoom: 12});
    else {
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      m.fitBounds([[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)]], {padding: 60, maxZoom: 14});
    }
    const u = new URL(location.href);
    u.searchParams.set('city', cityId);
    history.replaceState(null, '', u);
  }, [shown, ready]);

  useEffect(() => setSelected(null), [cityId]);

  useEffect(() => {
    if (current && map.current) map.current.easeTo({center: [current.coords[1], current.coords[0]], zoom: Math.max(map.current.getZoom(), 14)});
  }, [current]);

  return (
    <div className="map-shell">
      <aside className="map-side">
        <header>
          <p className="label">Map</p>
          <h1>Where I've eaten.</h1>
          <label className="sr-only" htmlFor="map-city">City</label>
          <select id="map-city" value={cityId} onChange={e => setCityId(e.target.value)}>
            <option value="all">Everywhere ({pins.length})</option>
            {cities.map(c => <option key={c.id} value={c.id}>{c.name} ({c.n})</option>)}
          </select>
          <div className="toggle" role="group" aria-label="Show" style={{marginTop: 16}}>
            {(['all', 'food', 'cafe'] as const).map(k => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'all' ? 'All' : k === 'food' ? 'Food' : 'Cafés'}</button>
            ))}
          </div>
        </header>
        {shown.map(p => (
          <button key={p.id} className="map-item" aria-current={p.id === selected} onClick={() => setSelected(p.id)}>
            {p.image ? <img src={p.image} alt="" loading="lazy" /> : <span className="ph0" />}
            <span><b>{p.title}</b><small>{p.place}{p.approx ? ' (area)' : ''}</small></span>
            <small>{p.scoreText ?? '—'}</small>
          </button>
        ))}
      </aside>
      <div className="map-canvas">
        <div ref={el} className="gl" role="region" aria-label="Map of reviewed restaurants" />
        {current && (
          <div className="map-pop">
            {current.image && <img src={current.image} alt="" />}
            <div className="in">
              <p className="label">{current.place}{current.approx ? ' (area)' : ''} · {current.scoreText ?? '—'}</p>
              <h3>{current.title}</h3>
              <a className="u" href={current.url}>Read ↗</a>
            </div>
            <button className="x" aria-label="Close" onClick={() => setSelected(null)}>×</button>
          </div>
        )}
      </div>
    </div>
  );
}
