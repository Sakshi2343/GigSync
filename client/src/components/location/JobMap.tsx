import { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { Link } from 'react-router';
import type { LatLng } from '../../types';
import { locationService } from '../../services/miscService';

export interface MapPoint extends LatLng {
  id: string;
  label: string;
  sublabel?: string;
}

/**
 * Shows jobs around the student. With Google Maps configured on the server it
 * renders a Static Maps image (requested through the backend, so the API key
 * never reaches the browser). Otherwise it draws an approximate plot from
 * coordinates and says so.
 */
export function JobMap({ origin, points, googleConfigured, radiusKm }: { origin: LatLng | null; points: MapPoint[]; googleConfigured: boolean; radiusKm?: number }) {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const center = origin || points[0] || null;

  useEffect(() => {
    if (!googleConfigured || !center) return;
    let url: string | null = null;
    let cancelled = false;
    locationService
      .staticMap(center, points)
      .then((u) => {
        url = u;
        if (!cancelled) setImageUrl(u);
      })
      .catch(() => !cancelled && setImageFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googleConfigured, center?.lat, center?.lng, points.map((p) => p.id).join()]);

  const plot = useMemo(() => {
    if (!center) return null;
    const all = [center, ...points];
    const kmX = (p: LatLng) => (p.lng - center.lng) * 111.32 * Math.cos((center.lat * Math.PI) / 180);
    const kmY = (p: LatLng) => (p.lat - center.lat) * 110.57;
    const extent = Math.max(2, radiusKm || 0, ...all.map((p) => Math.max(Math.abs(kmX(p)), Math.abs(kmY(p))))) * 1.15;
    const size = 320;
    const scale = size / 2 / extent;
    return {
      size,
      scale,
      extent,
      xy: (p: LatLng) => ({ x: size / 2 + kmX(p) * scale, y: size / 2 - kmY(p) * scale }),
    };
  }, [center, points, radiusKm]);

  if (!center || !plot) {
    return <div className="grid h-64 place-items-center rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">Add your location in your profile to see jobs on a map.</div>;
  }

  if (googleConfigured && imageUrl && !imageFailed) {
    return (
      <figure className="overflow-hidden rounded-2xl border border-slate-100 bg-white">
        <img src={imageUrl} alt={`Map of ${points.length} jobs near you`} className="h-auto w-full" />
        <figcaption className="px-4 py-2 text-xs text-slate-500">Map data © Google. Dark marker: you · orange markers: jobs.</figcaption>
      </figure>
    );
  }

  const activePoint = points.find((p) => p.id === active);
  const ringKm = radiusKm && radiusKm < plot.extent ? radiusKm : null;
  return (
    <figure className="rounded-2xl border border-slate-100 bg-white p-4">
      <svg viewBox={`0 0 ${plot.size} ${plot.size}`} className="mx-auto w-full max-w-sm" role="img" aria-label={`Approximate positions of ${points.length} jobs relative to you`}>
        <rect width={plot.size} height={plot.size} rx="16" className="fill-surface" />
        {[0.25, 0.5, 0.75].map((f) => (
          <g key={f} className="stroke-slate-200" strokeWidth="1">
            <line x1={plot.size * f} y1="0" x2={plot.size * f} y2={plot.size} />
            <line y1={plot.size * f} x1="0" y2={plot.size * f} x2={plot.size} />
          </g>
        ))}
        {ringKm && <circle cx={plot.size / 2} cy={plot.size / 2} r={ringKm * plot.scale} className="fill-brand-500/5 stroke-brand-300" strokeDasharray="4 4" />}
        {points.map((p) => {
          const { x, y } = plot.xy(p);
          return (
            <g key={p.id} onMouseEnter={() => setActive(p.id)} onMouseLeave={() => setActive(null)} className="cursor-pointer">
              <circle cx={x} cy={y} r="14" fill="transparent" />
              <circle cx={x} cy={y} r={active === p.id ? 8 : 6} className="fill-accent-500 stroke-white" strokeWidth="2" />
            </g>
          );
        })}
        {(() => {
          const { x, y } = plot.xy(center);
          return (
            <g>
              <circle cx={x} cy={y} r="8" className="fill-brand-800 stroke-white" strokeWidth="2" />
              <text x={x} y={y - 13} textAnchor="middle" className="fill-slate-700 text-[10px] font-semibold">
                You
              </text>
            </g>
          );
        })()}
      </svg>
      <div className="mt-2 min-h-10 text-center text-sm">
        {activePoint ? (
          <span>
            <span className="font-medium text-slate-800">{activePoint.label}</span>
            {activePoint.sublabel && <span className="text-slate-500"> · {activePoint.sublabel}</span>}
          </span>
        ) : (
          <span className="text-slate-400">Hover a dot to see the job</span>
        )}
      </div>
      <ul className="sr-only">
        {points.map((p) => (
          <li key={p.id}>
            <Link to={`/jobs/${p.id}`}>{p.label}</Link> {p.sublabel}
          </li>
        ))}
      </ul>
      <figcaption className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        {googleConfigured && imageFailed
          ? 'Google map image could not be loaded, so positions are drawn approximately.'
          : `Approximate positions from coordinates (Google Maps is not configured).${ringKm ? ' The dashed ring is the distance filter.' : ''}`}
      </figcaption>
    </figure>
  );
}
