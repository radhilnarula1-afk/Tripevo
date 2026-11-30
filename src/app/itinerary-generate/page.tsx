'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { VibeCheck } from '@/frontend/components/preferences/VibeCheck';
import { createClient } from '@/backend/db/supabase/client';
import DayDiscoveryWidget from '@/frontend/components/itinerary/DayDiscoveryWidget';
import VisaRequirementWidget from '@/frontend/components/VisaRequirementWidget';
import TrendPanel from '@/frontend/components/trends/TrendPanel';
import AuthButton from '@/frontend/components/AuthButton';
import CollabChat, { generateTripRoomCode } from '@/frontend/components/collab/CollabChat';
import {
  buildBookingURL,
  buildGoibiboURL,
  estimateHotelNightlyRate,
  inferTravelerType,
} from '@/backend/utils/affiliates';

interface DayItinerary {
  day: number;
  title: string;
  desc: string;
  activities: string[];
  weather_emoji?: string;
  day_budget_est?: string;
}

interface MapLocation {
  name: string;
  top?: number;
  left?: number;
  lat?: number;
  lng?: number;
  day?: number;
}

interface BudgetCategory {
  name: string;
  amount: string;
}

interface ItineraryData {
  days: DayItinerary[];
  map_locations: MapLocation[];
  total_budget: string;
  budget_usage_pct: number;
  budget_categories: BudgetCategory[];
}

interface WeatherDay {
  dayName: string;
  emoji: string;
  temp: number;
  condition: string;
  precipChance: number;
  isRainy: boolean;
}

interface WeatherForecast {
  latitude: number;
  longitude: number;
  locationName: string;
  country: string;
  forecast: WeatherDay[];
  alertMessage: string | null;
}

interface ChatMessage {
  id: string;
  senderId?: string;
  sender: string;
  avatarClass?: string;
  avatarColor?: string;
  text: string;
  timestamp: string;
  channelId?: string;
  votes?: number;
  upvotes?: number;
  downvotes?: number;
  voters?: Record<string, 'up' | 'down'>;
  userVoted?: 'up' | 'down' | null;
  isSuggestion?: boolean;
  dayAssociation?: number;
  addedToItinerary?: boolean;
  reactions?: Record<string, number>;
}

const LOADING_STEPS = [
  {
    title: 'Evaluating live local weather & seasonal forecasts',
    sub: 'Cross-referencing rainfall probabilities & golden hour windows',
  },
  {
    title: 'Calibrating budget tiers & luxury accommodations',
    sub: 'Scanning verified boutique hotels & exclusive private transfers',
  },
  {
    title: 'Architecting your bespoke day-by-day route',
    sub: 'Sequencing morning landmarks, dining hotspots & sunset spots',
  },
  {
    title: 'Validating GPS coordinates & map waypoints',
    sub: 'Finalizing interactive map markers & real-time transit paths',
  },
];

function ItineraryGenerateContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();

  const paramDest = searchParams.get('destination') || '';
  const paramStart = searchParams.get('start') || '';
  const paramEnd = searchParams.get('end') || '';
  const paramTravelers = searchParams.get('travelers') || '1 Traveler';
  const paramBudget = searchParams.get('budget') || 'Premium Luxury';
  const paramTripId = searchParams.get('tripId') || '';
  const paramLat = searchParams.get('lat');
  const paramLon = searchParams.get('lon');
  const parsedLat = paramLat !== null ? parseFloat(paramLat) : undefined;
  const parsedLon = paramLon !== null ? parseFloat(paramLon) : undefined;

  // Global App States
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [destination, setDestination] = useState(paramDest);
  const [generatedDestination, setGeneratedDestination] = useState('');
  const [draftDestination, setDraftDestination] = useState(paramDest);
  const [dateRange, setDateRange] = useState({ start: paramStart, end: paramEnd });
  const [travelers, setTravelers] = useState(paramTravelers);
  const [budgetLevel, setBudgetLevel] = useState(paramBudget);
  const [loading, setLoading] = useState(false);
  const [showVibeCheck, setShowVibeCheck] = useState(Boolean(paramDest) && !paramTripId);

  // Loaded Generation States
  const [itinerary, setItinerary] = useState<ItineraryData | null>(null);
  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [trends, setTrends] = useState<any>(null);
  const [shareToken, setShareToken] = useState('');
  const [itineraryId, setItineraryId] = useState('');

  // Auth & Save States
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  // UI Interactive States
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [activeActivityName, setActiveActivityName] = useState<string | null>(null);
  const [extractedIdeas, setExtractedIdeas] = useState<string[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activePreferences, setActivePreferences] = useState<any>(null);
  const [reschedulingDays, setReschedulingDays] = useState<Record<number, boolean>>({});
  const [rescheduledDays, setRescheduledDays] = useState<Record<number, boolean>>({});
  const [mapZooming, setMapZooming] = useState(false);
  const [restingDays, setRestingDays] = useState<Record<number, boolean>>({});
  const [collabLinkCopied, setCollabLinkCopied] = useState(false);

  // Map state
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapInstance, setMapInstance] = useState<any>(null);
  const markersLayerRef = useRef<any>(null);

  // Collaborative Chat States
  const [collabUserName, setCollabUserName] = useState('You');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [groupCode, setGroupCode] = useState<string>(() => generateTripRoomCode(paramDest || 'TripEvo'));
  const [inputGroupCode, setInputGroupCode] = useState('');
  const [isSyncingSession, setIsSyncingSession] = useState(false);
  const [isSessionConnected, setIsSessionConnected] = useState(false);
  const [collabConnectionStatus, setCollabConnectionStatus] = useState<'idle' | 'connected_supabase' | 'connected_local'>('idle');
  const [activePlannersCount, setActivePlannersCount] = useState(1);
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const supabaseChannelRef = useRef<any>(null);
  const localChannelRef = useRef<BroadcastChannel | null>(null);
  const currentUserIdRef = useRef(currentUserId);
  currentUserIdRef.current = currentUserId;
  const collabUserNameRef = useRef(collabUserName);
  collabUserNameRef.current = collabUserName;

  const triggerCustomToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Cleanly destroy any existing Leaflet map instance
  const destroyMapInstance = () => {
    if (markersLayerRef.current) {
      try { markersLayerRef.current.clearLayers(); } catch (_) {}
      markersLayerRef.current = null;
    }
    if (mapInstance) {
      try { mapInstance.remove(); } catch (_) {}
      setMapInstance(null);
    }
  };

  // Reset all stale itinerary state whenever URL query destination changes
  useEffect(() => {
    setDestination(paramDest);
    setDraftDestination(paramDest);
    setDateRange({ start: paramStart, end: paramEnd });
    setTravelers(paramTravelers);
    setBudgetLevel(paramBudget);

    if (!paramTripId) {
      destroyMapInstance();
      setItinerary(null);
      setGeneratedDestination('');
      setWeather(null);
      setTrends(null);
      setShareToken('');
      setItineraryId('');
      setActiveDayIdx(0);
      setActiveActivityName(null);
      setReschedulingDays({});
      setRescheduledDays({});
      setRestingDays({});
      setExtractedIdeas([]);
      setActivePreferences(null);
      setSaveSuccess(false);
      setShowVibeCheck(Boolean(paramDest));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramDest, paramStart, paramEnd, paramTravelers, paramBudget, paramTripId]);

  // Load saved trip if ?tripId= is provided
  useEffect(() => {
    if (!paramTripId) return;
    const loadSavedTrip = async () => {
      setLoading(true);
      setShowVibeCheck(false);
      try {
        const { data: trip, error } = await supabase
          .from('itineraries')
          .select('*')
          .eq('id', paramTripId)
          .single();

        if (!error && trip) {
          destroyMapInstance();
          const data = trip.itinerary_data as ItineraryData;
          setItinerary(data);
          setDestination(trip.destination);
          setGeneratedDestination(trip.destination);
          setDraftDestination(trip.destination);
          setItineraryId(trip.id);
          setShareToken(trip.share_token || '');
          const weatherObj = trip.weather_data || trip.preferences?.weather || null;
          setWeather(weatherObj);
          setActivePreferences(trip.preferences || { vibe: 'Premium Luxury', weather: weatherObj });
          setBudgetLevel(trip.preferences?.vibe || 'Premium Luxury');
          const tripRoom = generateTripRoomCode(trip.destination, trip.share_token || trip.id);
          setGroupCode(tripRoom);
          setIsSessionConnected(true);
          setChatMessages([
            {
              id: `msg-welcome-${Date.now()}`,
              sender: 'TripEvo Bot',
              avatarClass: 'bg-gradient-to-tr from-[#E87C5A] to-[#D4A853]',
              text: `Welcome to the ${trip.destination} expedition crew! Room ${tripRoom} is open.`,
              timestamp: 'Just now',
              upvotes: 0,
              downvotes: 0,
              voters: {},
              userVoted: null,
            },
          ]);
        } else {
          triggerCustomToast('Could not load saved trip.');
        }
      } catch (err) {
        console.error(err);
        triggerCustomToast('Failed to load saved trip.');
      } finally {
        setLoading(false);
      }
    };
    loadSavedTrip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paramTripId]);

  // Auth listener
  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setCurrentUser(user ?? null));
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setCurrentUser(session?.user ?? null);
    });
    return () => authListener.subscription.unsubscribe();
  }, [supabase]);

  // Per-tab user ID
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let uid = sessionStorage.getItem('tripevo_user_id');
    if (!uid) {
      uid = `user_host_${Math.random().toString(36).substring(2, 9)}`;
      sessionStorage.setItem('tripevo_user_id', uid);
    }
    setCurrentUserId(uid);
  }, []);

  // Theme sync
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Load Leaflet CDN
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ((window as any).L) {
      setMapLoaded(true);
      return;
    }
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    link.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
    link.crossOrigin = '';
    document.head.appendChild(link);

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
    script.crossOrigin = '';
    script.onload = () => setMapLoaded(true);
    document.head.appendChild(script);
  }, []);

  const isDayResting = (dayIdx: number) => {
    if (restingDays[dayIdx]) return true;
    const day = itinerary?.days?.[dayIdx];
    if (!day) return false;
    const text = `${day.title || ''} ${day.desc || ''}`.toLowerCase();
    return (
      text.includes('rest day') ||
      text.includes('relax day') ||
      text.includes('leisure day') ||
      text.includes('relaxation') ||
      text.includes('free day') ||
      text.includes('chill day')
    );
  };

  const getDestinationCenter = () => {
    if (weather?.latitude && weather?.longitude && weather.latitude !== 0) {
      return { lat: weather.latitude, lng: weather.longitude, hasRealCoords: true };
    }
    const validLocs = (itinerary?.map_locations || []).filter(
      (l: any) => typeof l.lat === 'number' && typeof l.lng === 'number' && l.lat !== 0 && l.lng !== 0
    );
    if (validLocs.length > 0) {
      const avgLat = validLocs.reduce((sum: number, l: any) => sum + l.lat, 0) / validLocs.length;
      const avgLng = validLocs.reduce((sum: number, l: any) => sum + l.lng, 0) / validLocs.length;
      return { lat: avgLat, lng: avgLng, hasRealCoords: true };
    }
    return { lat: 26.18, lng: 91.73, hasRealCoords: false };
  };

  const hasItinerary = Boolean(itinerary);

  // Initialize Leaflet map fresh when a new itinerary mounts, and clean up on unmount/destination change
  useEffect(() => {
    if (!mapLoaded || !hasItinerary) return;
    const L = (window as any).L;
    if (!L) return;

    const container = document.getElementById('real-map');
    if (!container) return;

    const center = getDestinationCenter();
    const defaultZoom = center.hasRealCoords ? 12 : 10;

    // Always create a clean map instance for this itinerary
    const map = L.map('real-map', {
      zoomControl: false,
      attributionControl: false,
    }).setView([center.lat, center.lng], defaultZoom);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);
    L.control.zoom({ position: 'topright' }).addTo(map);
    setMapInstance(map);

    setTimeout(() => {
      try { map.invalidateSize(); } catch (_) {}
    }, 250);

    return () => {
      try {
        markersLayerRef.current?.clearLayers();
        markersLayerRef.current = null;
        map.remove();
      } catch (_) {}
      setMapInstance(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapLoaded, hasItinerary, generatedDestination, itineraryId]);

  // Update map markers dynamically
  useEffect(() => {
    if (!mapInstance || !itinerary) return;
    try {
      if (!mapInstance.getPane?.('markerPane')) return;
    } catch (_) {
      return;
    }
    const L = (window as any).L;
    if (!L) return;

    setTimeout(() => {
      try { mapInstance.invalidateSize(); } catch (_) {}
    }, 100);

    const center = getDestinationCenter();
    if (!markersLayerRef.current) {
      markersLayerRef.current = L.layerGroup().addTo(mapInstance);
    }
    markersLayerRef.current.clearLayers();

    const makePinIcon = (isActive: boolean, stopNum: number | string, isResting: boolean) =>
      L.divIcon({
        className: 'custom-map-icon',
        html: `
        <div class="pin-marker-wrapper ${isActive ? 'is-active' : ''} ${isResting ? 'is-resting' : ''}">
          <div class="pin-marker-pulse"></div>
          <svg class="pin-marker-svg" width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 1C8.163 1 1 8.163 1 17C1 28.5 15.3 41.6 16.35 42.55C16.73 42.9 17.27 42.9 17.65 42.55C18.7 41.6 33 28.5 33 17C33 8.163 25.837 1 17 1Z" 
                  fill="${isActive ? '#E87C5A' : isResting ? '#6366F1' : '#D4A853'}" 
                  stroke="#FFFFFF" 
                  stroke-width="2" 
            />
            <circle cx="17" cy="17" r="7.5" fill="#FFFFFF" />
            <text x="17" y="20.5" text-anchor="middle" font-size="${isResting ? '9' : '10.5'}" font-weight="800" font-family="'DM Sans', -apple-system, sans-serif" fill="${isActive ? '#E87C5A' : isResting ? '#6366F1' : '#B8862E'}">
              ${isResting ? '🌴' : stopNum}
            </text>
          </svg>
        </div>`,
        iconSize: [34, 44],
        iconAnchor: [17, 43],
        popupAnchor: [0, -45],
      });

    const isCurrentDayResting = isDayResting(activeDayIdx);
    const dayLocations: any[] = [];

    const matchedLocs = (itinerary.map_locations || []).filter((loc: any, idx: number) => {
      let dayNum: number | null = null;
      if (typeof loc.day === 'number') {
        dayNum = loc.day;
      } else if (loc.day) {
        const match = String(loc.day).match(/\d+/);
        if (match) dayNum = parseInt(match[0], 10);
      }
      if (dayNum !== null) {
        return dayNum === activeDayIdx + 1 || (loc.day === activeDayIdx && !itinerary.map_locations.some((x: any) => x.day === 1));
      }
      return idx === activeDayIdx;
    });

    if (matchedLocs.length > 0) {
      matchedLocs.forEach((l: any, i: number) => {
        const isNearCenter =
          typeof l.lat === 'number' &&
          typeof l.lng === 'number' &&
          l.lat !== 0 &&
          l.lng !== 0 &&
          (!center.hasRealCoords || (Math.abs(l.lat - center.lat) <= 0.8 && Math.abs(l.lng - center.lng) <= 0.8));
        dayLocations.push({
          name: l.name || `Stop ${i + 1}`,
          lat: isNearCenter ? l.lat : center.lat + (i * 0.012 - 0.006),
          lng: isNearCenter ? l.lng : center.lng + (i * 0.012 - 0.006),
          isResting: isCurrentDayResting,
          stopNum: i + 1,
          desc: l.desc || '',
        });
      });
    } else {
      const dayData = itinerary.days[activeDayIdx];
      const hasActivities = dayData?.activities && dayData.activities.length > 0;
      if (isCurrentDayResting || !hasActivities) {
        dayLocations.push({
          name: dayData?.title || `Day ${activeDayIdx + 1}: Rest & Leisure`,
          lat: center.lat,
          lng: center.lng,
          isResting: true,
          stopNum: 1,
          desc: dayData?.desc || 'Relaxing leisure time, hotel spa, or local cafes',
        });
      } else {
        dayData.activities.forEach((act: string, idx: number) => {
          const angle = idx * ((2 * Math.PI) / Math.max(1, dayData.activities.length)) + activeDayIdx * 0.8;
          const radius = 0.012 + idx * 0.004;
          dayLocations.push({
            name: act,
            lat: center.lat + Math.sin(angle) * radius,
            lng: center.lng + Math.cos(angle) * radius,
            isResting: false,
            stopNum: idx + 1,
            desc: `Day ${activeDayIdx + 1} Activity`,
          });
        });
      }
    }

    const latLngs: [number, number][] = [];
    dayLocations.forEach((loc: any, idx: number) => {
      latLngs.push([loc.lat, loc.lng]);
      let isFocused = false;
      if (activeActivityName) {
        const actNorm = activeActivityName.toLowerCase();
        const nameNorm = String(loc.name || '').toLowerCase();
        isFocused =
          nameNorm.includes(actNorm) ||
          actNorm.includes(nameNorm) ||
          nameNorm.split(' ').some((w) => w.length > 3 && actNorm.includes(w));
      } else {
        isFocused = idx === 0;
      }

      const badgeText = loc.isResting ? '🌴 Rest & Leisure' : `📍 Day ${activeDayIdx + 1} · Stop ${loc.stopNum}`;
      const popupContent = `
        <div class="pin-popup-wrapper" style="color:#000000;">
          <div style="display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:800;color:${isFocused ? '#EA580C' : loc.isResting ? '#4F46E5' : '#D97706'};text-transform:uppercase;letter-spacing:0.06em;margin-bottom:3px;">
            ${badgeText}
          </div>
          <strong style="display:block;font-size:13px;font-weight:700;color:#000000;line-height:1.25;margin-bottom:2px;">${loc.name}</strong>
          ${loc.desc ? `<div style="font-size:11px;color:#334155;line-height:1.4;margin-top:2px;">${loc.desc}</div>` : ''}
        </div>
      `;

      const marker = L.marker([loc.lat, loc.lng], {
        icon: makePinIcon(isFocused, loc.stopNum, loc.isResting),
        zIndexOffset: isFocused ? 1000 : 100,
      }).bindPopup(popupContent, { closeButton: false, offset: [0, -42] });

      marker.addTo(markersLayerRef.current);
      if (isFocused) {
        marker.openPopup();
        mapInstance.flyTo([loc.lat, loc.lng], 14, { animate: true, duration: 0.95, easeLinearity: 0.25 });
      }
      marker.on('click', () => setActiveActivityName(loc.name));
    });

    if (!activeActivityName && latLngs.length > 0) {
      try {
        if (latLngs.length === 1) {
          mapInstance.flyTo(latLngs[0], 14, { animate: true, duration: 1.0, easeLinearity: 0.25 });
        } else {
          mapInstance.flyToBounds(L.latLngBounds(latLngs), {
            paddingTopLeft: [60, 60],
            paddingBottomRight: [60, 60],
            maxZoom: 14,
            animate: true,
            duration: 1.05,
            easeLinearity: 0.25,
          });
        }
      } catch (_) {}
    }

    return () => {
      try { markersLayerRef.current?.clearLayers(); } catch (_) {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapInstance, itinerary, activeDayIdx, activeActivityName, restingDays]);

  const handleDaySelect = (idx: number) => {
    if (idx === activeDayIdx) return;
    setMapZooming(true);
    setTimeout(() => setMapZooming(false), 600);
    setActiveDayIdx(idx);
    setActiveActivityName(null);
  };

  const handleMoveDay = (fromIdx: number, direction: 'up' | 'down', e: React.MouseEvent) => {
    e.stopPropagation();
    if (!itinerary) return;
    const toIdx = direction === 'up' ? fromIdx - 1 : fromIdx + 1;
    if (toIdx < 0 || toIdx >= itinerary.days.length) return;

    const newDays = [...itinerary.days];
    const temp = newDays[fromIdx];
    newDays[fromIdx] = newDays[toIdx];
    newDays[toIdx] = temp;

    const renumberedDays = newDays.map((d, i) => ({ ...d, day: i + 1 }));
    const updatedMapLocs = (itinerary.map_locations || []).map((loc: any) => {
      const locDay = typeof loc.day === 'number' ? loc.day : parseInt(String(loc.day).match(/\d+/)?.[0] || '1', 10);
      if (locDay === fromIdx + 1) return { ...loc, day: toIdx + 1 };
      if (locDay === toIdx + 1) return { ...loc, day: fromIdx + 1 };
      return loc;
    });

    setItinerary({ ...itinerary, days: renumberedDays, map_locations: updatedMapLocs });
    handleDaySelect(toIdx);
    triggerCustomToast(`Moved Day ${fromIdx + 1} to Day ${toIdx + 1} 📍`);
  };

  const handleRescheduleDayForIndoor = async (dayIdx: number) => {
    if (!itinerary) return;
    const targetDest = generatedDestination || destination;
    setReschedulingDays((prev) => ({ ...prev, [dayIdx]: true }));
    try {
      const response = await fetch('/api/regenerate-day', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: targetDest,
          dayNumber: dayIdx + 1,
          preferences: activePreferences || { vibe: budgetLevel, activityBiases: [], vibeTags: [], vibePhotoIds: [], weather },
        }),
      });
      if (!response.ok) throw new Error('Reschedule API failed');
      const data = await response.json();
      if (data.day) {
        const updatedDays = itinerary.days.map((day, idx) =>
          idx === dayIdx
            ? {
                ...day,
                title: data.day.title,
                desc: data.day.desc,
                activities: data.day.activities,
                weather_emoji: data.day.weather_emoji || '⛈️',
                day_budget_est: data.day.day_budget_est || day.day_budget_est,
              }
            : day
        );
        const updatedMapLocs = itinerary.map_locations.filter((loc: any) => loc.day !== dayIdx + 1);
        if (data.map_locations) updatedMapLocs.push(...data.map_locations);
        setItinerary({ ...itinerary, days: updatedDays, map_locations: updatedMapLocs });
        setRescheduledDays((prev) => ({ ...prev, [dayIdx]: true }));
        setMapZooming(true);
        setTimeout(() => setMapZooming(false), 700);
        triggerCustomToast(`Day ${dayIdx + 1} rescheduled for indoor activities!`);
      }
    } catch (err) {
      console.error(err);
      triggerCustomToast('Failed to reschedule day. Please try again.');
    } finally {
      setReschedulingDays((prev) => ({ ...prev, [dayIdx]: false }));
    }
  };

  const handleAddIdeaToDay = (idea: string) => {
    if (!itinerary) return;
    const updatedDays = itinerary.days.map((day, idx) =>
      idx === activeDayIdx ? { ...day, activities: [...day.activities, idea] } : day
    );
    setItinerary({
      ...itinerary,
      days: updatedDays,
      map_locations: [
        ...itinerary.map_locations,
        {
          name: idea,
          day: activeDayIdx + 1,
          lat: (weather?.latitude ?? 20) + (Math.random() - 0.5) * 0.04,
          lng: (weather?.longitude ?? 0) + (Math.random() - 0.5) * 0.04,
        },
      ],
    });
    setExtractedIdeas((prev) => prev.filter((x) => x !== idea));
  };

  const triggerItineraryGeneration = async (options: {
    photoIds?: string[];
    tags?: string[];
    activityBiases?: string[];
    overrideBudget?: string;
  }) => {
    const targetDest = destination.trim();
    if (!targetDest) {
      triggerCustomToast('Please enter a destination first.');
      return;
    }

    // Clear all previous trip state BEFORE starting generation so old location never leaks
    destroyMapInstance();
    setItinerary(null);
    setGeneratedDestination('');
    setWeather(null);
    setTrends(null);
    setShareToken('');
    setItineraryId('');
    setActiveDayIdx(0);
    setActiveActivityName(null);
    setReschedulingDays({});
    setRescheduledDays({});
    setRestingDays({});
    setSaveSuccess(false);

    setLoading(true);
    setShowVibeCheck(false);

    const effectiveBudget = options.overrideBudget || budgetLevel;
    const durationDays =
      dateRange.start && dateRange.end
        ? Math.max(1, Math.ceil((new Date(dateRange.end).getTime() - new Date(dateRange.start).getTime()) / 86400000))
        : 7;

    try {
      const res = await fetch('/api/generate-itinerary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          destination: targetDest,
          preferences: {
            vibe: effectiveBudget,
            durationDays,
            travelers,
            dateStart: dateRange.start,
            lat: typeof parsedLat === 'number' && !Number.isNaN(parsedLat) ? parsedLat : undefined,
            lon: typeof parsedLon === 'number' && !Number.isNaN(parsedLon) ? parsedLon : undefined,
            vibePhotoIds: options.photoIds || [],
            vibeTags: options.tags || [],
            activityBiases: options.activityBiases || [],
          },
        }),
      });

      if (!res.ok) throw new Error('API server returned generation error status.');
      const data = await res.json();

      if (data.itinerary && Array.isArray(data.itinerary.days) && data.itinerary.days.length > 0) {
        setActivePreferences({
          vibe: effectiveBudget,
          durationDays,
          dateStart: dateRange.start,
          vibePhotoIds: options.photoIds || [],
          vibeTags: options.tags || [],
          activityBiases: options.activityBiases || [],
          weather: data.weather,
        });
        setGeneratedDestination(targetDest);
        setItinerary(data.itinerary);
        setWeather(data.weather);
        setTrends(data.trends);
        setShareToken(data.share_token);
        setItineraryId(data.itinerary_id);
        setActiveDayIdx(0);
        if (typeof window !== 'undefined') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        const tripRoom = generateTripRoomCode(targetDest, data.itinerary_id || data.share_token);
        setGroupCode(tripRoom);
        setIsSessionConnected(true);
        setChatMessages([
          {
            id: `msg-welcome-${Date.now()}`,
            sender: 'TripEvo Bot',
            avatarClass: 'bg-gradient-to-tr from-[#E87C5A] to-[#D4A853]',
            text: `Welcome to the ${targetDest} expedition crew! Room ${tripRoom} is open. Use the day tabs to pitch spots, vote with your travelers, and click "+ Add to Itinerary" to sync them directly onto the live map.`,
            timestamp: 'Just now',
            upvotes: 0,
            downvotes: 0,
            voters: {},
            userVoted: null,
          },
        ]);
      } else {
        triggerCustomToast('Itinerary generation failed — please check your destination name and retry.');
        setShowVibeCheck(true);
      }
    } catch (err) {
      console.error(err);
      triggerCustomToast('Something went wrong. Please try again.');
      setShowVibeCheck(true);
    } finally {
      setLoading(false);
    }
  };

  const handleVibeCheckComplete = (
    selectedVibeIds: string[],
    mergedTags: string[],
    selectedBudget: string,
    activityBiases: string[]
  ) => {
    setBudgetLevel(selectedBudget);
    triggerItineraryGeneration({
      photoIds: selectedVibeIds,
      tags: mergedTags,
      activityBiases,
      overrideBudget: selectedBudget,
    });
  };

  const handleVibeCheckSkip = () => {
    triggerItineraryGeneration({});
  };

  const handleSwitchDestination = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftDestination.trim();
    if (!clean) {
      triggerCustomToast('Please enter a destination.');
      return;
    }
    const params = new URLSearchParams();
    params.set('destination', clean);
    if (dateRange.start) params.set('start', dateRange.start);
    if (dateRange.end) params.set('end', dateRange.end);
    if (travelers) params.set('travelers', travelers);
    router.push(`/itinerary-generate?${params.toString()}`);
  };

  const handleSaveItinerary = async () => {
    if (!itineraryId) return;
    if (!currentUser) {
      localStorage.setItem('TripEvo_pending_save_itinerary_id', itineraryId);
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }
    setSaveLoading(true);
    try {
      const res = await fetch('/api/auth/save-itinerary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itineraryId,
          destination: generatedDestination || destination,
          preferences: { vibe: budgetLevel, weather },
          itineraryData: itinerary,
        }),
      });
      if (res.ok) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      } else {
        const errorData = await res.json();
        triggerCustomToast(errorData.error || 'Failed to save itinerary.');
      }
    } catch (err) {
      console.error(err);
      triggerCustomToast('Error saving itinerary.');
    } finally {
      setSaveLoading(false);
    }
  };

  const handleShareTrip = () => {
    if (!shareToken) return;
    const shareUrl = `${window.location.origin}/share/${shareToken}`;
    navigator.clipboard.writeText(shareUrl);
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 3000);
  };

  const handleAffiliateClick = async (partnerName: string, affiliateType: string, url: string) => {
    try {
      await fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itineraryId: itineraryId || null, partnerName, affiliateType, destinationUrl: url }),
      });
    } catch (_) {}
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const broadcastEvent = (event: string, payload: any) => {
    if (supabaseChannelRef.current) {
      try {
        supabaseChannelRef.current.send({ type: 'broadcast', event, payload });
      } catch (_) {}
    }
    if (localChannelRef.current) {
      try {
        localChannelRef.current.postMessage({ event, payload });
      } catch (_) {}
    }
  };

  // Initialize per-tab user ID for collaborative voting & presence
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let tabUid = sessionStorage.getItem('tripevo_user_id');
    if (!tabUid) {
      tabUid = `user_host_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`;
      sessionStorage.setItem('tripevo_user_id', tabUid);
    }
    setCurrentUserId(tabUid);
  }, []);

  // Connect Supabase Realtime WebSocket & local BroadcastChannel for the active trip room
  useEffect(() => {
    if (!isSessionConnected || !groupCode) return;

    const chatChannelName = `tripevo-collab-${groupCode.toLowerCase()}`;
    let supabaseChannel: any = null;
    let localChannel: BroadcastChannel | null = null;

    const handleIncomingEvent = (event: string, payload: any) => {
      if (event === 'chat_message' && payload) {
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === payload.id)) return prev;
          return [...prev, payload];
        });
      } else if (event === 'vote_cast' && payload) {
        setChatMessages((prev) =>
          prev.map((m) => {
            if (m.id !== payload.id) return m;
            const voters = payload.voters || {};
            const voterKey = currentUserIdRef.current || collabUserNameRef.current || 'host';
            const upCount = typeof payload.upvotes === 'number' ? payload.upvotes : Object.values(voters).filter((v) => v === 'up').length;
            const downCount = typeof payload.downvotes === 'number' ? payload.downvotes : Object.values(voters).filter((v) => v === 'down').length;
            return {
              ...m,
              voters,
              upvotes: upCount,
              downvotes: downCount,
              userVoted: voters[voterKey] || null,
            };
          })
        );
      } else if (event === 'chat_message_updated' && payload) {
        setChatMessages((prev) =>
          prev.map((m) => (m.id === payload.id ? { ...m, ...payload } : m))
        );
      } else if (event === 'activity_added' && payload) {
        const targetDay = payload.day || 1;
        setItinerary((prev) => {
          if (!prev) return prev;
          const targetIdx = Math.max(0, Math.min((prev.days.length || 1) - 1, targetDay - 1));
          const updatedDays = prev.days.map((d, i) => {
            if (i === targetIdx) {
              if (d.activities.includes(payload.title)) return d;
              return { ...d, activities: [...d.activities, payload.title] };
            }
            return d;
          });
          return { ...prev, days: updatedDays };
        });
      }
    };

    const isSupabaseConfigured =
      supabase &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      !process.env.NEXT_PUBLIC_SUPABASE_URL.includes('placeholder');

    if (isSupabaseConfigured) {
      supabaseChannel = supabase
        .channel(chatChannelName, {
          config: {
            broadcast: { self: false },
            presence: { key: currentUserIdRef.current || collabUserNameRef.current || `host-${Date.now()}` },
          },
        })
        .on('broadcast', { event: 'chat_message' }, ({ payload }: any) => handleIncomingEvent('chat_message', payload))
        .on('broadcast', { event: 'vote_cast' }, ({ payload }: any) => handleIncomingEvent('vote_cast', payload))
        .on('broadcast', { event: 'chat_message_updated' }, ({ payload }: any) => handleIncomingEvent('chat_message_updated', payload))
        .on('broadcast', { event: 'activity_added' }, ({ payload }: any) => handleIncomingEvent('activity_added', payload))
        .on('presence', { event: 'sync' }, () => {
          const count = Object.keys(supabaseChannel.presenceState()).length;
          setActivePlannersCount(Math.max(1, count));
        })
        .subscribe((status: string) => {
          if (status === 'SUBSCRIBED') {
            supabaseChannelRef.current = supabaseChannel;
            setCollabConnectionStatus('connected_supabase');
            supabaseChannel.track({
              joined_at: new Date().toISOString(),
              user: collabUserNameRef.current || 'Host',
            });
          }
        });
    }

    try {
      localChannel = new BroadcastChannel(chatChannelName);
      localChannelRef.current = localChannel;
      if (!isSupabaseConfigured) {
        setCollabConnectionStatus('connected_local');
      }
      localChannel.onmessage = (e: MessageEvent) => {
        const { event, payload } = e.data || {};
        if (event) handleIncomingEvent(event, payload);
      };
    } catch (_) {}

    return () => {
      if (supabaseChannel) {
        supabase.removeChannel(supabaseChannel);
        supabaseChannelRef.current = null;
      }
      if (localChannel) {
        localChannel.close();
        localChannelRef.current = null;
      }
      setCollabConnectionStatus('idle');
    };
  }, [isSessionConnected, groupCode]);

  const handleChatMessageVote = (messageId: string, dir: 'up' | 'down') => {
    const voterKey = currentUserIdRef.current || currentUserId || 'host';
    let broadcastPayload: any = null;
    setChatMessages((prev) =>
      prev.map((msg) => {
        if (msg.id !== messageId) return msg;
        const currentVoters: Record<string, 'up' | 'down'> = { ...(msg.voters || {}) };
        if (currentVoters[voterKey] === dir) delete currentVoters[voterKey];
        else currentVoters[voterKey] = dir;
        const upCount = Object.values(currentVoters).filter((v) => v === 'up').length;
        const downCount = Object.values(currentVoters).filter((v) => v === 'down').length;
        broadcastPayload = { id: messageId, voters: currentVoters, upvotes: upCount, downvotes: downCount };
        return { ...msg, voters: currentVoters, upvotes: upCount, downvotes: downCount, userVoted: currentVoters[voterKey] || null };
      })
    );
    if (broadcastPayload) broadcastEvent('vote_cast', broadcastPayload);
  };

  // Loader Component
  const Loader = () => {
    const [stepIndex, setStepIndex] = useState(0);
    useEffect(() => {
      const id = setInterval(() => setStepIndex((p) => (p + 1) % LOADING_STEPS.length), 2400);
      return () => clearInterval(id);
    }, []);
    const currentStep = LOADING_STEPS[stepIndex];
    return (
      <div className="loading-overlay fixed inset-0 z-[9999] flex items-center justify-center bg-[var(--bg-page)]/85 backdrop-blur-md p-4">
        <div className="bg-[var(--bg-glass)] border border-[var(--border)] backdrop-blur-2xl rounded-3xl p-8 sm:p-10 max-w-md w-[90%] mx-auto text-center shadow-[0_24px_80px_rgba(0,0,0,0.4)] relative overflow-hidden">
          <div className="relative mx-auto w-20 h-20 mb-6 flex items-center justify-center">
            <div className="absolute inset-0 rounded-full border-[3px] border-white/10 border-t-[#E87C5A] border-r-[#D4A853] animate-spin"></div>
            <div className="relative z-10 w-10 h-10 rounded-full bg-gradient-to-tr from-[#E87C5A] to-[#D4A853] flex items-center justify-center shadow-lg">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
              </svg>
            </div>
          </div>
          <div className="font-serif text-2xl sm:text-[26px] font-semibold text-[var(--text-primary)] tracking-tight mb-2">
            TripEvo is crafting {destination}
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs text-[var(--text-secondary)] mb-4">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E87C5A] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#E87C5A]"></span>
            </span>
            <span>Step {stepIndex + 1} of {LOADING_STEPS.length}</span>
          </div>
          <div className="min-h-[58px] flex flex-col items-center justify-center">
            <div className="text-sm font-medium text-[var(--text-primary)]">{currentStep.title}</div>
            <div className="text-xs text-[var(--text-secondary)] mt-1">{currentStep.sub}</div>
          </div>
          <div className="w-full bg-white/5 h-1.5 rounded-full mt-6 overflow-hidden border border-white/5">
            <div
              className="h-full bg-gradient-to-r from-[#E87C5A] via-[#D4A853] to-[#6C5CE7] rounded-full transition-all duration-700 ease-out"
              style={{ width: `${((stepIndex + 1) / LOADING_STEPS.length) * 100}%` }}
            />
          </div>
        </div>
      </div>
    );
  };

  const displayDest = generatedDestination || destination;

  return (
    <div style={{ position: 'relative', overflowX: 'hidden', minHeight: '100vh' }}>
      {loading && <Loader />}

      {toastMessage && (
        <div className="fixed top-24 right-6 z-[9999] bg-white/10 dark:bg-[#1A1035]/80 backdrop-blur-xl border border-[#E87C5A]/50 rounded-2xl px-6 py-4 shadow-2xl flex items-center gap-3">
          <div className="text-sm font-semibold text-[var(--text-primary)]">{toastMessage}</div>
        </div>
      )}

      {/* ─── NAVIGATION NAVBAR ─── */}
      <nav>
        <Link href="/" className="nav-logo" style={{ textDecoration: 'none' }}>
          TripEvo<span className="nav-logo-dot" />AI
        </Link>

        {/* Quick Destination Switcher in Header */}
        <form onSubmit={handleSwitchDestination} className="flex items-center gap-2 bg-[var(--bg-glass)] border border-[var(--border)] rounded-full px-3 py-1.5">
          <input
            id="generate-page-destination-input"
            type="text"
            value={draftDestination}
            onChange={(e) => setDraftDestination(e.target.value)}
            placeholder="Plan another destination..."
            className="bg-transparent border-none outline-none text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] w-32 sm:w-48 px-2"
          />
          <button
            type="submit"
            className="px-3 py-1 rounded-full bg-[#E87C5A] text-white text-xs font-bold border-none cursor-pointer hover:opacity-90 transition-opacity"
          >
            Go
          </button>
        </form>

        <div className="nav-right" style={{ gap: '16px' }}>
          <button
            className="theme-toggle"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            title="Toggle color theme"
          >
            <div className="toggle-thumb">
              <svg className="sun-icon" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#D4A853" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
              <svg className="moon-icon" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#E87C5A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            </div>
          </button>
          <AuthButton />
          <Link href="/" className="nav-cta" style={{ textDecoration: 'none' }}>
            Home
          </Link>
        </div>
      </nav>

      {/* ─── NO DESTINATION SELECTED STATE ─── */}
      {!destination && !loading && !itinerary && (
        <section className="relative min-h-[85vh] flex flex-col items-center justify-center px-6 pt-24">
          <div className="max-w-xl w-full bg-[var(--bg-glass)] border border-[var(--border)] rounded-3xl p-8 text-center shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-[#E87C5A] mb-3">TripEvo Itinerary Generator</div>
            <h1 className="font-['Playfair_Display'] text-3xl sm:text-4xl font-bold text-[var(--text-primary)] mb-3">
              Where are you heading?
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mb-6">
              Enter a destination to start a clean, dedicated itinerary generation session.
            </p>
            <form onSubmit={handleSwitchDestination} className="flex flex-col sm:flex-row gap-3">
              <input
                id="standalone-destination-input"
                type="text"
                value={draftDestination}
                onChange={(e) => setDraftDestination(e.target.value)}
                placeholder="e.g. North Goa, Goa or Manali, Himachal"
                className="flex-1 px-4 py-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] text-sm text-[var(--text-primary)] outline-none focus:border-[#E87C5A]"
              />
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-gradient-to-br from-[#E87C5A] to-[#d4693e] text-white font-bold text-sm border-none cursor-pointer shadow-lg hover:scale-[1.02] transition-all"
              >
                Start Planning
              </button>
            </form>
          </div>
        </section>
      )}

      {/* ─── VIBE CHECK STEP ─── */}
      {showVibeCheck && destination && !itinerary && (
        <section className="relative min-h-[90vh] flex flex-col items-center justify-center bg-[var(--bg-page)] pt-20">
          <div style={{ width: '100%', zIndex: 10, position: 'relative' }}>
            <VibeCheck
              key={destination}
              destination={destination}
              onComplete={handleVibeCheckComplete}
              onSkip={handleVibeCheckSkip}
              onIdeasExtracted={(ideas) => setExtractedIdeas(ideas)}
            />
          </div>
        </section>
      )}

      {/* ─── GENERATED ITINERARY VIEW ─── */}
      {itinerary && (
        <>
          <section id="itinerary-view" className="itinerary" style={{ paddingTop: '110px' }}>
            <div className="itin-container">
              <div className="section-label" style={{ textAlign: 'center' }}>Live Itinerary Generated</div>
              <h2 className="section-title" style={{ textAlign: 'center', marginBottom: '10px' }}>
                Day-by-Day Journey in <em>{displayDest}</em>
              </h2>
              <p style={{ textAlign: 'center', fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '24px' }}>
                Optimized for <strong style={{ color: '#E87C5A' }}>{budgetLevel}</strong>. Active weather patterns evaluated.
              </p>

              <div className="flex items-center justify-center gap-3 mb-8 flex-wrap">
                {shareToken && (
                  <button
                    onClick={handleShareTrip}
                    className="px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:scale-[1.02] active:scale-95 shadow-lg flex items-center gap-2 cursor-pointer"
                    style={{
                      background: shareCopied
                        ? 'linear-gradient(135deg, #10B981 0%, #059669 100%)'
                        : 'linear-gradient(135deg, #E87C5A 0%, #D4A853 100%)',
                    }}
                  >
                    {shareCopied ? 'Link Copied!' : 'Share & Co-Plan'}
                  </button>
                )}

                <button
                  onClick={handleSaveItinerary}
                  disabled={saveLoading}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:scale-[1.02] active:scale-95 shadow-lg flex items-center gap-2 disabled:opacity-70 cursor-pointer border-none"
                  style={{
                    background: saveSuccess
                      ? 'linear-gradient(135deg, #10B981 0%, #059669 100%)'
                      : 'linear-gradient(135deg, #242132 0%, #151221 100%)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {saveSuccess ? 'Saved to Account!' : saveLoading ? 'Saving...' : 'Save to Account'}
                </button>

                <button
                  onClick={() => {
                    destroyMapInstance();
                    setItinerary(null);
                    setGeneratedDestination('');
                    setWeather(null);
                    setTrends(null);
                    setReschedulingDays({});
                    setRescheduledDays({});
                    setActivePreferences(null);
                    setShowVibeCheck(true);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold transition-all hover:scale-[1.02] active:scale-95 shadow-lg flex items-center gap-2 cursor-pointer no-print"
                  style={{ background: 'var(--bg-glass)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
                >
                  Regenerate
                </button>

                <button
                  onClick={() => window.print()}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all hover:scale-[1.02] active:scale-95 shadow-lg flex items-center gap-2 cursor-pointer no-print"
                  style={{ background: 'linear-gradient(135deg, #242132 0%, #151221 100%)', border: '1px solid var(--border)' }}
                >
                  Download PDF
                </button>
              </div>

              {/* Interactive Real Leaflet Map */}
              <div className="w-full mb-8 relative z-10 no-print">
                <div
                  className="itin-map w-full h-[280px] md:h-[450px] aspect-auto"
                  style={{
                    position: 'relative',
                    overflow: 'hidden',
                    borderRadius: '22px',
                    transition: 'transform 0.5s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.5s ease',
                    transform: mapZooming ? 'scale(1.012)' : 'scale(1)',
                    boxShadow: mapZooming
                      ? '0 0 0 2px rgba(232,124,90,0.5), 0 20px 60px rgba(232,124,90,0.15)'
                      : '0 8px 32px rgba(0,0,0,0.25)',
                  }}
                >
                  <div id="real-map" style={{ width: '100%', height: '100%', borderRadius: '22px' }} />

                  {/* Map overlay card */}
                  <div className="absolute top-4 right-4 z-[400] w-[270px] bg-white dark:bg-[#1E1F22] rounded-xl shadow-[0_8px_30px_rgb(0,0,0,0.18)] border border-[var(--border)] overflow-hidden hidden sm:block">
                    <div className="p-3 border-b border-[var(--border)] bg-gray-50 dark:bg-[#2B2D31] flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-[#E87C5A] animate-pulse" />
                        <span className="text-xs font-bold text-[var(--text-muted)] uppercase tracking-wider">Day {itinerary.days[activeDayIdx]?.day}</span>
                      </div>
                      <button
                        onClick={() => {
                          const loc = itinerary.map_locations?.find((l: any) => l.day === activeDayIdx + 1);
                          const q = loc ? `${loc.lat},${loc.lng}` : encodeURIComponent(displayDest);
                          window.open(`https://www.google.com/maps/search/?api=1&query=${q}`, '_blank', 'noopener,noreferrer');
                        }}
                        className="bg-black dark:bg-white text-white dark:text-black text-[10px] px-2.5 py-1 rounded-full font-semibold transition-transform hover:scale-105 cursor-pointer border-none"
                      >
                        Open in Maps
                      </button>
                    </div>
                    <div className="p-3">
                      <div className="text-[10px] font-bold text-[var(--text-muted)] uppercase mb-1 tracking-wider">Location</div>
                      <div className="text-sm font-bold text-[var(--text-primary)] mb-2 leading-tight flex items-center gap-1.5">
                        <span>{itinerary.map_locations?.find((l: any) => l.day === activeDayIdx + 1)?.name || itinerary.days[activeDayIdx]?.title}</span>
                      </div>
                      <div className="text-[10px] font-bold text-[var(--text-muted)] uppercase mb-1 tracking-wider">
                        {isDayResting(activeDayIdx) ? 'Experience' : 'Morning'}
                      </div>
                      <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
                        {isDayResting(activeDayIdx)
                          ? itinerary.days[activeDayIdx]?.desc || 'Recharge, spa, local dining or beach lounge'
                          : itinerary.days[activeDayIdx]?.activities[0] || 'Explore the area'}
                      </div>
                    </div>
                  </div>

                  {/* Day navigation arrows on map */}
                  <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[400] flex items-center gap-2">
                    <button
                      onClick={() => handleDaySelect(Math.max(0, activeDayIdx - 1))}
                      disabled={activeDayIdx === 0}
                      className="w-8 h-8 rounded-full flex items-center justify-center border-none cursor-pointer transition-all disabled:opacity-30"
                      style={{ background: 'rgba(14,11,31,0.85)', color: '#fff' }}
                    >
                      ‹
                    </button>
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full" style={{ background: 'rgba(14,11,31,0.85)' }}>
                      {itinerary.days.map((_, i) => (
                        <button
                          key={i}
                          onClick={() => handleDaySelect(i)}
                          className="border-none cursor-pointer p-0"
                          style={{
                            width: i === activeDayIdx ? '20px' : '6px',
                            height: '6px',
                            borderRadius: '3px',
                            background: i === activeDayIdx ? '#E87C5A' : 'rgba(255,255,255,0.35)',
                          }}
                        />
                      ))}
                    </div>
                    <button
                      onClick={() => handleDaySelect(Math.min(itinerary.days.length - 1, activeDayIdx + 1))}
                      disabled={activeDayIdx === itinerary.days.length - 1}
                      className="w-8 h-8 rounded-full flex items-center justify-center border-none cursor-pointer transition-all disabled:opacity-30"
                      style={{ background: 'rgba(14,11,31,0.85)', color: '#fff' }}
                    >
                      ›
                    </button>
                  </div>
                </div>
              </div>

              {weather && weather.alertMessage && (
                <div className="weather-note max-w-4xl mx-auto mb-8">
                  <strong style={{ color: '#E87C5A' }}>Weather Reschedule Alert:</strong> {weather.alertMessage}
                </div>
              )}

              <div className="itin-grid">
                <div className="flex flex-col">
                  <div className="itin-days">
                    {itinerary.days.map((day, idx) => {
                      const isActive = idx === activeDayIdx;
                      return (
                        <div key={idx} className={`itin-day ${isActive ? 'active' : ''}`} onClick={() => handleDaySelect(idx)}>
                          <div className="flex flex-col items-center gap-1 flex-shrink-0">
                            <div className={`day-num ${isDayResting(idx) ? '!bg-indigo-600 !border-indigo-400 !text-white' : ''}`}>
                              {isDayResting(idx) ? '🌴' : day.day}
                            </div>
                            <div className="flex flex-col gap-0.5 no-print" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={(e) => handleMoveDay(idx, 'up', e)}
                                disabled={idx === 0}
                                className="w-5 h-4 flex items-center justify-center bg-[var(--bg-glass)] border border-[var(--border)] rounded text-[9px] text-[var(--text-muted)] disabled:opacity-20 cursor-pointer"
                              >
                                ▲
                              </button>
                              <button
                                type="button"
                                onClick={(e) => handleMoveDay(idx, 'down', e)}
                                disabled={idx === itinerary.days.length - 1}
                                className="w-5 h-4 flex items-center justify-center bg-[var(--bg-glass)] border border-[var(--border)] rounded text-[9px] text-[var(--text-muted)] disabled:opacity-20 cursor-pointer"
                              >
                                ▼
                              </button>
                            </div>
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="day-weather mb-1.5 flex items-center gap-1.5 font-bold text-xs" style={{ opacity: 1 }}>
                              <span>{day.weather_emoji || '☀️'}</span>
                              <span style={{ color: 'var(--text-secondary)' }}>{weather?.forecast[idx]?.condition || 'Clear Sky'}</span>
                            </div>
                            <div className="day-title">{day.title}</div>
                            <p className="day-desc">{day.desc}</p>

                            {weather?.forecast[idx]?.isRainy && (
                              <div
                                style={{
                                  marginTop: '12px',
                                  padding: '12px 16px',
                                  borderRadius: '12px',
                                  background: rescheduledDays[idx] ? 'rgba(16, 185, 129, 0.08)' : 'rgba(232, 124, 90, 0.08)',
                                  border: rescheduledDays[idx] ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(232, 124, 90, 0.3)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: '12px',
                                }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span style={{ fontSize: '12px', color: rescheduledDays[idx] ? '#10B981' : '#E87C5A', fontWeight: 600 }}>
                                  {rescheduledDays[idx] ? '✓' : '⛈️'} Recommend indoor activities
                                </span>
                                {!rescheduledDays[idx] && (
                                  <button
                                    onClick={() => handleRescheduleDayForIndoor(idx)}
                                    disabled={reschedulingDays[idx]}
                                    style={{ padding: '6px 12px', background: '#E87C5A', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer' }}
                                  >
                                    {reschedulingDays[idx] ? 'Rescheduling...' : 'Apply'}
                                  </button>
                                )}
                              </div>
                            )}

                            <div className="mt-4 flex flex-col gap-4 relative pl-4 border-l-2 border-[#E87C5A]/30">
                              {day.activities.map((act, actIdx) => {
                                const timeSlots = ['Morning (9:00 AM)', 'Late Morning (11:30 AM)', 'Afternoon (2:00 PM)', 'Late Afternoon (4:30 PM)', 'Evening (7:00 PM)', 'Night (9:30 PM)'];
                                const timeLabel = timeSlots[actIdx] ?? `Activity ${actIdx + 1}`;
                                return (
                                  <div
                                    key={actIdx}
                                    onClick={() => setActiveActivityName(act)}
                                    className="relative flex flex-col bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg p-3 w-full shadow-sm cursor-pointer"
                                  >
                                    <div className="absolute -left-[21px] top-4 w-2.5 h-2.5 rounded-full bg-[#E87C5A] border-2 border-[var(--bg-page)]" />
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#E87C5A] mb-1">{timeLabel}</span>
                                    <span className="text-sm text-[var(--text-primary)]">{act}</span>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="day-meta mt-3 pt-2 border-t border-[var(--border)] flex justify-between items-center text-xs text-[var(--text-muted)]">
                              <span>Est. Activities Budget: ₹{day.day_budget_est || '8,500'}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {extractedIdeas.length > 0 && (
                    <div className="mt-8 bg-[var(--bg-glass)] border border-[var(--border)] rounded-2xl p-5 shadow-xl">
                      <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] mb-2">Custom Saved Ideas</h3>
                      <div className="flex flex-col gap-2">
                        {extractedIdeas.map((idea, idx) => (
                          <div key={idx} className="flex items-center justify-between bg-[var(--bg-card)] border border-[var(--border)] rounded-xl p-3">
                            <span className="text-sm text-[var(--text-primary)] font-medium">{idea}</span>
                            <button
                              onClick={() => handleAddIdeaToDay(idea)}
                              className="px-3 py-1.5 bg-[#E87C5A] text-white rounded-lg text-xs font-bold border-none cursor-pointer"
                            >
                              + Add to Day {activeDayIdx + 1}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Complete Your Trip Box */}
                  {(() => {
                    const nights = itinerary.days.length;
                    const profile = inferTravelerType(travelers);
                    const totalPeople = profile.adults + (profile.children || 0);
                    const roomsNeeded = Math.max(1, Math.ceil(totalPeople / 2));
                    const nightlyRate = estimateHotelNightlyRate(budgetLevel);
                    const hotelTotal = nightlyRate * roomsNeeded * nights;
                    const fallbackDailyAct = budgetLevel.toLowerCase().includes('backpacker') ? 2500 : budgetLevel.toLowerCase().includes('balanced') ? 5500 : 12000;
                    const actTotal = itinerary.days.reduce((sum, d) => {
                      const raw = parseInt(String(d.day_budget_est || fallbackDailyAct).replace(/,/g, ''), 10);
                      return sum + (Number.isNaN(raw) ? fallbackDailyAct : raw);
                    }, 0);
                    const grandTotal = hotelTotal + actTotal;
                    const checkIn = dateRange.start || new Date().toISOString().split('T')[0];
                    const checkOut = dateRange.end || new Date(Date.now() + nights * 86400000).toISOString().split('T')[0];
                    const allHotelsUrl = buildBookingURL(displayDest, checkIn, checkOut, profile);
                    const goibiboUrl = buildGoibiboURL(displayDest, checkIn, checkOut, profile.adults, profile.children);
                    return (
                      <div className="mx-0 mt-8 mb-6 rounded-2xl p-5 border" style={{ background: 'linear-gradient(135deg, var(--bg-card) 0%, var(--bg-alt) 100%)', borderColor: 'var(--border)' }}>
                        <div className="text-xs font-bold uppercase tracking-wider mb-3" style={{ color: 'var(--text-primary)' }}>
                          Complete Your Trip — {nights} nights in {displayDest} ({totalPeople} {totalPeople === 1 ? 'Traveler' : 'Travelers'}, {roomsNeeded} {roomsNeeded === 1 ? 'Room' : 'Rooms'})
                        </div>
                        <div className="flex gap-4 mb-4 text-xs flex-wrap" style={{ color: 'var(--text-muted)' }}>
                          <span>Activities: <strong style={{ color: 'var(--text-primary)' }}>₹{actTotal.toLocaleString('en-IN')}</strong></span>
                          <span>Hotels ({budgetLevel}): <strong style={{ color: 'var(--text-primary)' }}>~₹{hotelTotal.toLocaleString('en-IN')}</strong></span>
                          <span>Est. Total: <strong style={{ color: '#E87C5A' }}>₹{grandTotal.toLocaleString('en-IN')}</strong></span>
                        </div>
                        <div className="flex items-center gap-3 flex-wrap">
                          <button
                            onClick={() => handleAffiliateClick('Booking.com', 'hotel', allHotelsUrl)}
                            className="px-4 py-2 rounded-xl text-sm font-bold text-white border-none cursor-pointer"
                            style={{ background: 'linear-gradient(135deg, #003580 0%, #0071c2 100%)' }}
                          >
                            Book all hotels on Booking.com
                          </button>
                          <button
                            onClick={() => handleAffiliateClick('Goibibo', 'hotel', goibiboUrl)}
                            className="px-4 py-2 rounded-xl text-sm font-bold cursor-pointer"
                            style={{ background: 'var(--bg-glass)', color: '#E87C5A', border: '1px solid #E87C5A44' }}
                          >
                            View on Goibibo
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Right Column */}
                <div className="itin-right">
                  {itinerary.days[activeDayIdx] && (
                    <div className="mb-4">
                      <DayDiscoveryWidget
                        activeDayIdx={activeDayIdx}
                        dayData={itinerary.days[activeDayIdx]}
                        destination={displayDest}
                        dateRange={dateRange}
                        travelers={travelers}
                        budgetLevel={budgetLevel}
                        onAffiliateClick={handleAffiliateClick}
                      />
                    </div>
                  )}
                  <TrendPanel trends={trends} destination={displayDest} />
                  <VisaRequirementWidget destination={displayDest} />
                  {weather && (
                    <div className="weather-widget">
                      <div className="weather-header">
                        <div className="weather-title">{weather.forecast.length}-Day Weather Forecast</div>
                        <div className="weather-dest">{weather.locationName}, {weather.country}</div>
                      </div>
                      <div className="weather-days">
                        {weather.forecast.map((wDay, idx) => (
                          <div
                            key={idx}
                            className={`weather-day ${wDay.isRainy ? 'rain' : ''} ${idx === activeDayIdx ? 'active' : ''}`}
                          >
                            <div className="weather-day-label">{wDay.dayName}</div>
                            <div className="weather-icon">{wDay.emoji}</div>
                            <div className="weather-temp">{wDay.temp}°C</div>
                            <div className="weather-precip">{wDay.precipChance}%</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Expedition Room */}
          <section id="collab-section" className="relative py-16 px-4 sm:px-6 overflow-hidden" style={{ background: 'var(--bg-alt)' }}>
            <div className="max-w-6xl mx-auto w-full">
              <CollabChat
                messages={chatMessages}
                onSendMessage={(text: string, isProposal: boolean, day: number, channelId: string) => {
                  const newMsg: ChatMessage = {
                    id: `msg-${Date.now()}`,
                    senderId: currentUserId,
                    sender: collabUserName || 'You',
                    avatarClass: 'av-amber',
                    text,
                    channelId,
                    timestamp: 'Just now',
                    isSuggestion: isProposal,
                    dayAssociation: day,
                    upvotes: 0,
                    downvotes: 0,
                    voters: {},
                    userVoted: null,
                  };
                  setChatMessages((prev) => [...prev, newMsg]);
                  broadcastEvent('chat_message', newMsg);
                }}
                onVote={handleChatMessageVote}
                onAddToItinerary={(msgId: string, title: string, dayNum: number) => {
                  const targetIdx = Math.max(0, Math.min((itinerary.days.length || 1) - 1, dayNum - 1));
                  setItinerary((prev) => {
                    if (!prev) return prev;
                    const updatedDays = prev.days.map((d, i) =>
                      i === targetIdx ? { ...d, activities: [...d.activities, title] } : d
                    );
                    return { ...prev, days: updatedDays };
                  });
                  setChatMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, addedToItinerary: true } : m)));
                  broadcastEvent('chat_message_updated', { id: msgId, addedToItinerary: true });
                  broadcastEvent('activity_added', { id: `collab-${msgId}`, day: targetIdx + 1, title });
                  triggerCustomToast(`Added to Day ${targetIdx + 1} 📍`);
                }}
                roomCode={groupCode}
                destination={displayDest}
                days={itinerary.days}
                activePlannersCount={activePlannersCount}
                currentUserId={currentUserId}
                currentUserName={collabUserName}
                onChangeUserName={(name: string) => setCollabUserName(name)}
                shareUrl={shareToken ? `${typeof window !== 'undefined' ? window.location.origin : ''}/share/${shareToken}?room=${groupCode}` : undefined}
                collabLinkCopied={collabLinkCopied}
                onCopyLink={() => {
                  const inviteUrl = shareToken
                    ? `${window.location.origin}/share/${shareToken}?room=${groupCode}`
                    : `${window.location.origin}/itinerary-generate?destination=${encodeURIComponent(displayDest)}`;
                  navigator.clipboard.writeText(inviteUrl);
                  setCollabLinkCopied(true);
                  triggerCustomToast('Invite link copied to clipboard!');
                  setTimeout(() => setCollabLinkCopied(false), 2500);
                }}
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default function ItineraryGeneratePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-page)] text-[var(--text-primary)]">
          Loading TripEvo Generator...
        </div>
      }
    >
      <ItineraryGenerateContent />
    </Suspense>
  );
}
