'use client';

import React, { useState, useEffect } from 'react';
import { Navigation, MapPin, Globe } from 'lucide-react';

interface LocationPickerProps {
  destination: string;
  onSelect: (location: string, coords?: { lat: number; lon: number }) => void;
}

interface PlaceSuggestion {
  city: string;
  sub: string;
  lat?: number;
  lon?: number;
}

// Balanced global starter suggestions shown only when the input is empty
const GLOBAL_STARTERS: PlaceSuggestion[] = [
  { city: 'Tokyo, Japan', sub: 'Shibuya, shrines & Michelin dining', lat: 35.6762, lon: 139.6503 },
  { city: 'Bali, Indonesia', sub: 'Ubud jungles, temples & surf beaches', lat: -8.4095, lon: 115.1889 },
  { city: 'Paris, France', sub: 'Eiffel Tower, Louvre & riverside cafes', lat: 48.8566, lon: 2.3522 },
  { city: 'North Goa, Goa, India', sub: 'Coastal forts, beaches & nightlife', lat: 15.5439, lon: 73.7553 },
  { city: 'Interlaken, Switzerland', sub: 'Swiss Alps, lakes & scenic trains', lat: 46.6863, lon: 7.8632 },
  { city: 'New York, United States', sub: 'Manhattan, Broadway & skyline', lat: 40.7128, lon: -74.006 },
];

export default function LocationPicker({ destination, onSelect }: LocationPickerProps) {
  const [loadingLocation, setLoadingLocation] = useState(false);
  const [remoteResults, setRemoteResults] = useState<PlaceSuggestion[]>([]);
  const [isSearchingRemote, setIsSearchingRemote] = useState(false);

  const query = destination.trim();

  // Live worldwide Photon autocomplete for any destination (2+ characters)
  useEffect(() => {
    if (query.length < 2) {
      setRemoteResults([]);
      setIsSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setIsSearchingRemote(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places-autocomplete?q=${encodeURIComponent(query)}`);
        if (!res.ok) throw new Error('Autocomplete failed');
        const data = await res.json();
        if (!cancelled && Array.isArray(data.results)) {
          setRemoteResults(
            data.results.map((r: { label: string; sub: string; lat?: number; lon?: number }) => ({
              city: r.label,
              sub: r.sub,
              lat: r.lat,
              lon: r.lon,
            }))
          );
        }
      } catch (_) {
        if (!cancelled) setRemoteResults([]);
      } finally {
        if (!cancelled) setIsSearchingRemote(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const handleNearbyClick = () => {
    setLoadingLocation(true);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          try {
            const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
            const data = await res.json();
            const city = data.address.city || data.address.town || data.address.state || 'Unknown Location';
            onSelect(`${city}, ${data.address.country || ''}`, { lat: latitude, lon: longitude });
          } catch (error) {
            console.error('Geocoding error', error);
            onSelect('Nearby (Location Found)', { lat: latitude, lon: longitude });
          } finally {
            setLoadingLocation(false);
          }
        },
        (error) => {
          console.error(error);
          setLoadingLocation(false);
          alert('Location access denied. Please enable it in your browser.');
        }
      );
    } else {
      setLoadingLocation(false);
      alert('Geolocation is not supported by your browser.');
    }
  };

  const displayedList = query.length >= 2 ? remoteResults : GLOBAL_STARTERS;

  return (
    <div
      id="destination-autocomplete-dropdown"
      className="absolute top-[120%] left-0 w-full sm:w-[440px] bg-[var(--bg-glass)] backdrop-blur-2xl border border-[var(--border)] rounded-[32px] p-5 shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-200 max-h-[420px] overflow-y-auto"
    >
      <div className="flex items-center justify-between mb-3 px-2">
        <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
          {query.length >= 2 ? `Global destinations for "${query}"` : 'Popular global destinations'}
        </h3>
        {isSearchingRemote && (
          <span className="text-[11px] text-[var(--text-muted)] animate-pulse">Searching...</span>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        {!query && (
          <button
            type="button"
            onClick={handleNearbyClick}
            disabled={loadingLocation}
            className="flex items-center gap-4 w-full text-left p-2.5 hover:bg-[var(--card-hover)] rounded-2xl transition-all disabled:opacity-50 cursor-pointer border-none bg-transparent"
          >
            <div className="w-11 h-11 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500 shrink-0">
              {loadingLocation ? (
                <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
              ) : (
                <Navigation size={20} />
              )}
            </div>
            <div>
              <div className="font-medium text-[14px] text-[var(--text-primary)]">Nearby</div>
              <div className="text-[12px] text-[var(--text-muted)] mt-0.5">Find what&apos;s around you</div>
            </div>
          </button>
        )}

        {displayedList.map((item, i) => (
          <button
            type="button"
            key={`${item.city}-${i}`}
            onClick={() =>
              onSelect(
                item.city,
                typeof item.lat === 'number' && typeof item.lon === 'number'
                  ? { lat: item.lat, lon: item.lon }
                  : undefined
              )
            }
            className="flex items-center gap-4 w-full text-left p-2.5 hover:bg-[var(--card-hover)] rounded-2xl transition-all cursor-pointer border-none bg-transparent"
          >
            <div className="w-11 h-11 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] flex items-center justify-center shrink-0">
              <Globe size={20} className="text-sky-400" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-medium text-[14px] text-[var(--text-primary)] truncate">{item.city}</div>
              <div className="text-[12px] text-[var(--text-muted)] mt-0.5 truncate">{item.sub}</div>
            </div>
          </button>
        ))}

        {query.length >= 2 && !isSearchingRemote && (
          <button
            type="button"
            onClick={() => onSelect(query)}
            className="flex items-center gap-4 w-full text-left p-2.5 hover:bg-[var(--card-hover)] rounded-2xl transition-all cursor-pointer border-none bg-transparent"
          >
            <div className="w-11 h-11 rounded-xl bg-[#E87C5A]/15 border border-[#E87C5A]/30 flex items-center justify-center text-[#E87C5A] shrink-0">
              <MapPin size={20} />
            </div>
            <div>
              <div className="font-medium text-[14px] text-[var(--text-primary)]">Search &quot;{query}&quot;</div>
              <div className="text-[12px] text-[var(--text-muted)] mt-0.5">Use exact typed destination</div>
            </div>
          </button>
        )}
      </div>
    </div>
  );
}
