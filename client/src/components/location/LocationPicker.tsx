import { useEffect, useState } from 'react';
import { Crosshair, MapPin, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import type { City, LocationInput } from '../../types';
import { errorMessage } from '../../services/api';
import { locationService } from '../../services/miscService';
import { Button } from '../ui/Button';
import { Input, Select } from '../ui/Form';

let cityCache: City[] | null = null;

/**
 * Location input. Works without Google Maps: pick a city from the built-in list
 * or use the browser's location. With GOOGLE_MAPS_API_KEY on the server,
 * "Find" geocodes the typed address with Google instead.
 */
export function LocationPicker({ value, onChange, label = 'Location' }: { value: LocationInput; onChange: (v: LocationInput) => void; label?: string }) {
  const [cities, setCities] = useState<City[]>(cityCache || []);
  const [finding, setFinding] = useState(false);
  const [locating, setLocating] = useState(false);
  const [source, setSource] = useState<string | null>(null);

  useEffect(() => {
    if (cityCache) return;
    locationService
      .cities()
      .then(({ cities: c }) => {
        cityCache = c;
        setCities(c);
      })
      .catch((err) => toast.error(errorMessage(err)));
  }, []);

  const pickCity = (name: string) => {
    const c = cities.find((x) => x.name === name);
    if (!c) return onChange({ ...value, city: name || undefined });
    setSource('City centre (approximate)');
    onChange({ ...value, city: c.name, lat: c.lat, lng: c.lng });
  };

  const find = async () => {
    const q = [value.address, value.city].filter(Boolean).join(', ');
    if (q.trim().length < 2) return toast.error('Type an address or choose a city first.');
    setFinding(true);
    try {
      const r = await locationService.geocode(q);
      onChange({ ...value, lat: r.lat, lng: r.lng, city: r.city || value.city });
      setSource(r.source === 'google' ? 'Google Maps' : 'City centre (approximate — Google Maps not configured)');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setFinding(false);
    }
  };

  const useMine = () => {
    if (!navigator.geolocation) return toast.error('Your browser does not support location access.');
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({ ...value, lat: Number(pos.coords.latitude.toFixed(6)), lng: Number(pos.coords.longitude.toFixed(6)) });
        setSource('Your device location');
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === err.PERMISSION_DENIED ? 'Location permission was denied. Choose a city instead.' : 'Could not get your location.');
      },
      { timeout: 10000 }
    );
  };

  const hasCoords = value.lat !== undefined && value.lng !== undefined;
  const cityOptions = cities.map((c) => ({ value: c.name, label: `${c.name}, ${c.region}` }));
  if (value.city && !cities.some((c) => c.name === value.city)) cityOptions.unshift({ value: value.city, label: value.city });

  return (
    <fieldset className="space-y-3">
      <legend className="text-sm font-medium text-slate-700">{label}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="City" value={value.city || ''} onChange={(e) => pickCity(e.target.value)} options={cityOptions} placeholder="Choose a city" />
        <Input label="Area / address (optional)" value={value.address || ''} onChange={(e) => onChange({ ...value, address: e.target.value })} placeholder="e.g. FC Road, Shivajinagar" />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" icon={<Search className="size-4" />} onClick={find} loading={finding}>
          Find on map
        </Button>
        <Button variant="outline" size="sm" icon={<Crosshair className="size-4" />} onClick={useMine} loading={locating}>
          Use my current location
        </Button>
        <span className="inline-flex items-center gap-1 text-xs text-slate-500">
          <MapPin className="size-3.5" />
          {hasCoords ? `${value.lat!.toFixed(4)}, ${value.lng!.toFixed(4)}${source ? ` · ${source}` : ''}` : 'No coordinates yet — distance matching uses your city.'}
        </span>
      </div>
    </fieldset>
  );
}
