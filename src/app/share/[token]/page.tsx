'use client';

import React, { useState, useEffect } from 'react';
import { createClient } from '@/backend/db/supabase/client';
import AuthButton from '@/frontend/components/AuthButton';
import CollabChat, { ChatMessage, generateTripRoomCode } from '@/frontend/components/collab/CollabChat';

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
  top: number;
  left: number;
  lat?: number;
  lng?: number;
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

interface VoteCount {
  up: number;
  down: number;
  userVote: 'up' | 'down' | null;
}

export default function SharedItineraryPage({ params }: { params: { token: string } }) {
  const token = params.token;
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [itinerary, setItinerary] = useState<any>(null);
  const [itineraryId, setItineraryId] = useState<string>('');
  const [itineraryData, setItineraryData] = useState<ItineraryData | null>(null);
  const [weather, setWeather] = useState<WeatherForecast | null>(null);
  const [votes, setVotes] = useState<Record<string, VoteCount>>({});
  const [voterSessionId, setVoterSessionId] = useState<string>('');
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [activeActivityName, setActiveActivityName] = useState<string | null>(null);

  // Chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatGuestName, setChatGuestName] = useState<string>('Guest');
  const [collabLinkCopied, setCollabLinkCopied] = useState(false);
  const [activePlanners, setActivePlanners] = useState(1);
  const [currentUserId, setCurrentUserId] = useState<string>('');

  // Map state
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapInstance, setMapInstance] = useState<any>(null);
  const [mapMarkers, setMapMarkers] = useState<any[]>([]);

  // Ref to subscribed chat channel and persistent local broadcast channel
  const chatChannelRef = React.useRef<any>(null);
  const localChannelRef = React.useRef<BroadcastChannel | null>(null);

  // Room code from ?room= query param (set when main page shares a collab link)
  const [roomCode, setRoomCode] = useState<string>('');

  // Active room code computed (isolated per trip & destination)
  const activeRoomCode = roomCode || (itinerary?.destination ? generateTripRoomCode(itinerary.destination, itineraryId || token) : (itineraryId ? generateTripRoomCode('Expedition', itineraryId) : 'TRIP-EXPEDITION'));

  // Initialize Voter Session ID, User ID, and read ?room= param
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Distinct per-tab User ID using sessionStorage
    let tabUid = sessionStorage.getItem('tripevo_user_id');
    if (!tabUid) {
      tabUid = `user_guest_${Math.random().toString(36).substring(2, 9)}_${Date.now()}`;
      sessionStorage.setItem('tripevo_user_id', tabUid);
    }
    setCurrentUserId(tabUid);

    // Distinct per-tab Guest Name
    let savedName = sessionStorage.getItem('tripevo_collab_guest_name');
    if (!savedName) {
      const guestNum = Math.floor(100 + Math.random() * 900);
      savedName = `Traveler ${guestNum}`;
      sessionStorage.setItem('tripevo_collab_guest_name', savedName);
    }
    setChatGuestName(savedName);

    let localSessionId = localStorage.getItem('tripevo_voter_session_id');
    if (!localSessionId) {
      localSessionId = `voter_${Math.random().toString(36).substring(2, 15)}_${Date.now()}`;
      localStorage.setItem('tripevo_voter_session_id', localSessionId);
    }
    setVoterSessionId(localSessionId);

    // Pick up room code from URL e.g. /share/abc123?room=TEVE-1234
    const urlParams = new URLSearchParams(window.location.search);
    const room = urlParams.get('room');
    if (room) setRoomCode(room.toUpperCase());
  }, []);

  const currentUserIdRef = React.useRef(currentUserId);
  currentUserIdRef.current = currentUserId;
  const chatGuestNameRef = React.useRef(chatGuestName);
  chatGuestNameRef.current = chatGuestName;

  // Fetch Itinerary and Votes
  useEffect(() => {
    if (!token) return;

    const fetchItineraryAndVotes = async () => {
      try {
        setLoading(true);
        // Fetch itinerary details by token
        const { data: itinData, error: itinError } = await supabase
          .from('itineraries')
          .select('*')
          .eq('share_token', token)
          .single();

        if (itinError || !itinData) {
          console.warn('Itinerary token not found in database, providing collaborative mock itinerary for session:', token);
          const fallbackItin = {
            id: `itin-${token}`,
            destination: 'Tokyo, Japan',
            preferences: { travelers: 'Group Expedition' }
          };
          const fallbackData: ItineraryData = {
            days: [
              {
                day: 1,
                title: 'Neon Arrival & Shibuya Crossing',
                desc: 'Touchdown in Tokyo, dive into the electrifying energy of Shibuya, and celebrate our first night together.',
                activities: ['Shibuya Crossing Sky Deck', 'Hachiko Statue & Center Gai', 'Omoide Yokocho Izakaya Dinner'],
                weather_emoji: '☀️',
                day_budget_est: '₹14,500'
              },
              {
                day: 2,
                title: 'Historic Asakusa & Akihabara Electric Town',
                desc: 'Experience old world heritage at Senso-ji temple followed by cutting edge tech, anime, and arcade culture.',
                activities: ['Senso-ji Temple & Nakamise Dori', 'Tokyo Skytree Panoramic View', 'Akihabara Retro Arcade Exploration'],
                weather_emoji: '⛅',
                day_budget_est: '₹18,200'
              },
              {
                day: 3,
                title: 'Mount Fuji Day Trip & Onsen',
                desc: 'Scenic drive to Lake Kawaguchi with breathtaking views of Mt Fuji and traditional hot spring relaxation.',
                activities: ['Lake Kawaguchiko Ropeway', 'Chureito Pagoda Fuji Vista', 'Traditional Onsen Bathing Experience'],
                weather_emoji: '🏔️',
                day_budget_est: '₹22,000'
              }
            ],
            map_locations: [
              { name: 'Shibuya Crossing Sky Deck', top: 40, left: 35, lat: 35.6595, lng: 139.7004 },
              { name: 'Senso-ji Temple & Nakamise Dori', top: 25, left: 65, lat: 35.7148, lng: 139.7967 },
              { name: 'Chureito Pagoda Fuji Vista', top: 60, left: 20, lat: 35.5015, lng: 138.8016 }
            ],
            total_budget: '₹54,700',
            budget_usage_pct: 68,
            budget_categories: [
              { name: 'Accommodation', amount: '24,000' },
              { name: 'Dining & Izakayas', amount: '16,500' },
              { name: 'Activities & Transport', amount: '14,200' }
            ]
          };
          setItinerary(fallbackItin);
          setItineraryId(fallbackItin.id);
          setItineraryData(fallbackData);
          setChatMessages(prev => {
            if (prev.length > 0) return prev;
            return [{
              id: `msg-welcome-${Date.now()}`,
              sender: 'TripEvo Bot',
              avatarClass: 'bg-gradient-to-tr from-[#E87C5A] to-[#D4A853]',
              text: `Welcome to the ${fallbackItin.destination} expedition crew! Use the day tabs to pitch spots, vote with your travelers, and click "+ Add to Itinerary" to sync them directly onto the live map.`,
              timestamp: 'Just now',
              upvotes: 0,
              downvotes: 0,
              voters: {},
              userVoted: null
            }];
          });
          setLoading(false);
          return;
        }

        setItinerary(itinData);
        setItineraryId(itinData.id);
        setItineraryData(itinData.itinerary_data as ItineraryData);
        setChatMessages(prev => {
          if (prev.length > 0) return prev;
          return [{
            id: `msg-welcome-${Date.now()}`,
            sender: 'TripEvo Bot',
            avatarClass: 'bg-gradient-to-tr from-[#E87C5A] to-[#D4A853]',
            text: `Welcome to the ${itinData.destination || 'Expedition'} crew! Use the day tabs to pitch spots and vote in real time.`,
            timestamp: 'Just now',
            upvotes: 0,
            downvotes: 0,
            voters: {},
            userVoted: null
          }];
        });
        
        // Retrieve weather from preferences or weather_data column
        const prefs = itinData.preferences as any;
        const weatherObj = itinData.weather_data || prefs?.weather || null;
        setWeather(weatherObj);

        // Fetch votes for this itinerary
        await fetchVotes(itinData.id);
      } catch (err) {
        console.error('Error fetching shared data:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchItineraryAndVotes();
  }, [token, voterSessionId]);

  // Fetch Votes Helper
  const fetchVotes = async (idToQuery: string) => {
    if (!idToQuery || !voterSessionId) return;

    const { data: votesList, error } = await supabase
      .from('itinerary_votes')
      .select('*')
      .eq('itinerary_id', idToQuery);

    if (error) {
      console.error('Error fetching votes:', error);
      return;
    }

    // Process and aggregate votes
    const votesMap: Record<string, VoteCount> = {};
    
    // Pre-initialize empty structures
    if (itineraryData?.days) {
      itineraryData.days.forEach((day, dayIdx) => {
        day.activities.forEach((_, actIdx) => {
          const key = `day_${dayIdx}_act_${actIdx}`;
          votesMap[key] = { up: 0, down: 0, userVote: null };
        });
      });
    }

    votesList?.forEach((v: any) => {
      const key = v.activity_slot_id;
      if (!votesMap[key]) {
        votesMap[key] = { up: 0, down: 0, userVote: null };
      }
      
      if (v.vote === 'up') {
        votesMap[key].up += 1;
      } else if (v.vote === 'down') {
        votesMap[key].down += 1;
      }

      if (v.voter_session_id === voterSessionId) {
        votesMap[key].userVote = v.vote as 'up' | 'down';
      }
    });

    setVotes(votesMap);
  };

  // Setup Realtime listener for votes
  useEffect(() => {
    if (!itineraryId || !voterSessionId) return;

    const channelName = `realtime-shared-votes-${itineraryId}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'itinerary_votes',
          filter: `itinerary_id=eq.${itineraryId}`,
        },
        () => {
          // Re-fetch votes when database notifications arrive
          fetchVotes(itineraryId);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [itineraryId, voterSessionId, itineraryData]);

  // Broadcast event across both Supabase and local multi-tab BroadcastChannel
  const broadcastEvent = (event: string, payload: any) => {
    // 1. Live Supabase Realtime channel
    if (chatChannelRef.current) {
      try {
        chatChannelRef.current.send({
          type: 'broadcast',
          event,
          payload
        });
      } catch (err) {
        console.warn('Supabase broadcast failed:', err);
      }
    }

    // 2. Persistent Browser BroadcastChannel
    try {
      if (localChannelRef.current) {
        localChannelRef.current.postMessage({ event, payload });
      } else {
        const tempChannel = new BroadcastChannel(`tripevo-collab-${activeRoomCode.toLowerCase()}`);
        tempChannel.postMessage({ event, payload });
        setTimeout(() => tempChannel.close(), 1000);
      }
    } catch (err) {
      console.warn('Local tab broadcast failed:', err);
    }
  };

  // Setup Realtime Chat Channel & BroadcastChannel
  useEffect(() => {
    if (!itineraryId && !roomCode) return;

    const chatChannelName = `tripevo-collab-${activeRoomCode.toLowerCase()}`;
    let localChannel: any = null;

    // 1. Connect Supabase Realtime Channel
    const chatChannel = supabase
      .channel(chatChannelName, {
        config: { broadcast: { self: false }, presence: { key: chatGuestName || 'Guest' } }
      })
      .on('broadcast', { event: 'chat_message' }, ({ payload }: any) => {
        setChatMessages(prev => {
          if (prev.some(m => m.id === payload.id)) return prev;
          return [...prev, payload];
        });
      })
      .on('broadcast', { event: 'vote_cast' }, ({ payload }: any) => {
        setChatMessages(prev =>
          prev.map(m => {
            if (m.id !== payload.id) return m;
            const voters = payload.voters || {};
            const voterKey = currentUserIdRef.current || currentUserId || chatGuestNameRef.current || 'guest';
            const upCount = typeof payload.upvotes === 'number' ? payload.upvotes : Object.values(voters).filter(v => v === 'up').length;
            const downCount = typeof payload.downvotes === 'number' ? payload.downvotes : Object.values(voters).filter(v => v === 'down').length;
            return {
              ...m,
              voters,
              upvotes: upCount,
              downvotes: downCount,
              userVoted: voters[voterKey] || null
            };
          })
        );
      })
      .on('broadcast', { event: 'chat_message_updated' }, ({ payload }: any) => {
        setChatMessages(prev =>
          prev.map(m => m.id === payload.id ? { ...m, ...payload } : m)
        );
      })
      .on('broadcast', { event: 'activity_added' }, ({ payload }: any) => {
        const targetDay = payload.day || 1;
        setItineraryData(prev => {
          if (!prev) return prev;
          const updatedDays = prev.days.map((d, i) => {
            if (i === targetDay - 1) {
              if (d.activities.includes(payload.title)) return d;
              return { ...d, activities: [...d.activities, payload.title] };
            }
            return d;
          });
          return { ...prev, days: updatedDays };
        });
      })
      .on('presence', { event: 'sync' }, () => {
        const count = Object.keys(chatChannel.presenceState()).length;
        setActivePlanners(Math.max(1, count));
      })
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          chatChannelRef.current = chatChannel;
          chatChannel.track({
            joined_at: new Date().toISOString(),
            user: chatGuestNameRef.current || 'Guest'
          });
        }
      });

    // 2. Setup Persistent Local BroadcastChannel
    try {
      localChannel = new BroadcastChannel(chatChannelName);
      localChannelRef.current = localChannel;

      localChannel.onmessage = (e: MessageEvent) => {
        const { event, payload } = e.data || {};
        if (event === 'chat_message') {
          setChatMessages(prev => {
            if (prev.some(m => m.id === payload.id)) return prev;
            return [...prev, payload];
          });
        } else if (event === 'vote_cast') {
          setChatMessages(prev =>
            prev.map(m => {
              if (m.id !== payload.id) return m;
              const voters = payload.voters || {};
              const voterKey = currentUserIdRef.current || currentUserId || chatGuestNameRef.current || 'guest';
              const upCount = typeof payload.upvotes === 'number' ? payload.upvotes : Object.values(voters).filter(v => v === 'up').length;
              const downCount = typeof payload.downvotes === 'number' ? payload.downvotes : Object.values(voters).filter(v => v === 'down').length;
              return {
                ...m,
                voters,
                upvotes: upCount,
                downvotes: downCount,
                userVoted: voters[voterKey] || null
              };
            })
          );
        } else if (event === 'chat_message_updated') {
          setChatMessages(prev =>
            prev.map(m => m.id === payload.id ? { ...m, ...payload } : m)
          );
        } else if (event === 'activity_added') {
          const targetDay = payload.day || 1;
          setItineraryData(prev => {
            if (!prev) return prev;
            const updatedDays = prev.days.map((d, i) => {
              if (i === targetDay - 1) {
                if (d.activities.includes(payload.title)) return d;
                return { ...d, activities: [...d.activities, payload.title] };
              }
              return d;
            });
            return { ...prev, days: updatedDays };
          });
        }
      };
    } catch (err) {
      console.warn('Share page BroadcastChannel init error:', err);
    }

    return () => {
      supabase.removeChannel(chatChannel);
      chatChannelRef.current = null;
      if (localChannel) {
        localChannel.close();
        localChannelRef.current = null;
      }
    };
  }, [itineraryId, roomCode, activeRoomCode]);

  // Collab Chat Handlers
  const handleSendCollabMessage = (text: string, isProposal: boolean, day: number, channelId: string = 'general') => {
    if (!text.trim()) return;

    const name = chatGuestName || 'Traveler';
    const messageId = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newMsg: ChatMessage = {
      id: messageId,
      senderId: currentUserId || 'guest',
      sender: name,
      avatarClass: 'bg-gradient-to-tr from-[#007AFF] to-[#5856D6]',
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      channelId: channelId,
      upvotes: 0,
      downvotes: 0,
      voters: {},
      userVoted: null,
      isSuggestion: isProposal,
      dayAssociation: isProposal ? day : (channelId !== 'all' ? day : undefined)
    };

    setChatMessages(prev => {
      if (prev.some(m => m.id === newMsg.id)) return prev;
      return [...prev, newMsg];
    });

    broadcastEvent('chat_message', newMsg);
  };

  const handleVoteCollabMessage = (messageId: string, dir: 'up' | 'down') => {
    const voterKey = currentUserIdRef.current || currentUserId || chatGuestNameRef.current || 'guest';
    let broadcastPayload: any = null;

    setChatMessages(prev =>
      prev.map(msg => {
        if (msg.id !== messageId) return msg;

        const currentVoters: Record<string, 'up' | 'down'> = { ...(msg.voters || {}) };
        const currentVote = currentVoters[voterKey];

        if (currentVote === dir) {
          delete currentVoters[voterKey];
        } else {
          currentVoters[voterKey] = dir;
        }

        const upCount = Object.values(currentVoters).filter(v => v === 'up').length;
        const downCount = Object.values(currentVoters).filter(v => v === 'down').length;

        const updatedMsg: ChatMessage = {
          ...msg,
          voters: currentVoters,
          upvotes: upCount,
          downvotes: downCount,
          userVoted: currentVoters[voterKey] || null
        };

        broadcastPayload = {
          id: messageId,
          voters: currentVoters,
          upvotes: upCount,
          downvotes: downCount
        };

        return updatedMsg;
      })
    );

    if (broadcastPayload) {
      broadcastEvent('vote_cast', broadcastPayload);
    }
  };

  const handleAddCollabActivityToItinerary = (messageId: string, activityName: string, dayNum: number) => {
    if (!itineraryData) return;
    const targetIdx = Math.max(0, Math.min(itineraryData.days.length - 1, dayNum - 1));

    const updatedDays = itineraryData.days.map((d, i) => {
      if (i === targetIdx) {
        if (d.activities.includes(activityName)) return d;
        return { ...d, activities: [...d.activities, activityName] };
      }
      return d;
    });

    setItineraryData({
      ...itineraryData,
      days: updatedDays
    });

    setChatMessages(prev =>
      prev.map(m => m.id === messageId ? { ...m, addedToItinerary: true } : m)
    );

    broadcastEvent('chat_message_updated', { id: messageId, addedToItinerary: true });
    broadcastEvent('activity_added', {
      id: `collab-${messageId}`,
      day: dayNum,
      title: activityName,
      proposedBy: chatGuestName || 'Guest',
      votes: 1
    });
  };

  const handleCopyCollabLink = () => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('room', activeRoomCode);
    navigator.clipboard.writeText(url.toString());
    setCollabLinkCopied(true);
    setTimeout(() => setCollabLinkCopied(false), 2500);
  };

  const handleChangeUserName = (newName: string) => {
    setChatGuestName(newName);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('tripevo_collab_guest_name', newName);
    }
  };

  // Handle Casting a Vote
  const castVote = async (dayIdx: number, actIdx: number, direction: 'up' | 'down') => {
    if (!itineraryId || !voterSessionId) return;

    const key = `day_${dayIdx}_act_${actIdx}`;
    const current = votes[key] || { up: 0, down: 0, userVote: null };

    // Toggle vote logic
    if (current.userVote === direction) {
      // Undo vote
      // Optimistic update
      setVotes(prev => {
        const curr = prev[key] || { up: 0, down: 0, userVote: null };
        return {
          ...prev,
          [key]: {
            ...curr,
            up: direction === 'up' ? Math.max(0, curr.up - 1) : curr.up,
            down: direction === 'down' ? Math.max(0, curr.down - 1) : curr.down,
            userVote: null
          }
        };
      });

      const { error } = await supabase
        .from('itinerary_votes')
        .delete()
        .match({
          itinerary_id: itineraryId,
          activity_slot_id: key,
          voter_session_id: voterSessionId
        });

      if (error) {
        console.error('Delete vote failed:', error);
        fetchVotes(itineraryId); // Rollback
      }
    } else {
      // Cast new vote or flip vote direction
      const oldDirection = current.userVote;
      
      // Optimistic update
      setVotes(prev => {
        const curr = prev[key] || { up: 0, down: 0, userVote: null };
        const nextUp = direction === 'up' ? curr.up + 1 : curr.up;
        const nextDown = direction === 'down' ? curr.down + 1 : curr.down;
        const finalUp = oldDirection === 'up' ? Math.max(0, nextUp - 1) : nextUp;
        const finalDown = oldDirection === 'down' ? Math.max(0, nextDown - 1) : nextDown;
        
        return {
          ...prev,
          [key]: {
            up: finalUp,
            down: finalDown,
            userVote: direction
          }
        };
      });

      const { error } = await supabase
        .from('itinerary_votes')
        .upsert({
          itinerary_id: itineraryId,
          activity_slot_id: key,
          voter_session_id: voterSessionId,
          vote: direction
        }, {
          onConflict: 'itinerary_id,activity_slot_id,voter_session_id'
        });

      if (error) {
        console.error('Upsert vote failed:', error);
        fetchVotes(itineraryId); // Rollback
      }
    }
  };

  // Leaflet CDN Script injector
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
    script.onload = () => {
      setMapLoaded(true);
    };
    document.head.appendChild(script);
  }, []);

  // Dynamic helper to resolve true destination center from weather or AI locations
  const getDestinationCenter = () => {
    if (weather?.latitude && weather?.longitude && weather.latitude !== 0) {
      return { lat: weather.latitude, lng: weather.longitude, hasRealCoords: true };
    }
    const validLocs = (itineraryData?.map_locations || []).filter(
      (l: any) => typeof l.lat === 'number' && typeof l.lng === 'number' && l.lat !== 0 && l.lng !== 0
    );
    if (validLocs.length > 0) {
      const avgLat = validLocs.reduce((sum: number, l: any) => sum + l.lat, 0) / validLocs.length;
      const avgLng = validLocs.reduce((sum: number, l: any) => sum + l.lng, 0) / validLocs.length;
      return { lat: avgLat, lng: avgLng, hasRealCoords: true };
    }
    return { lat: 26.18, lng: 91.73, hasRealCoords: false };
  };

  // Initialize leaflet map instance
  useEffect(() => {
    if (!mapLoaded || !itineraryData) return;
    const L = (window as any).L;
    if (!L) return;

    const center = getDestinationCenter();
    const defaultZoom = center.hasRealCoords ? 12 : 10;

    let map = mapInstance;
    const container = document.getElementById('shared-map');
    if (!container) return;

    if (!map) {
      map = L.map('shared-map', {
        zoomControl: false,
        attributionControl: false
      }).setView([center.lat, center.lng], defaultZoom);

      const tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

      L.tileLayer(tileUrl, { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
      L.control.zoom({ position: 'topright' }).addTo(map);
      setMapInstance(map);

      setTimeout(() => {
        try { map.invalidateSize(); } catch (_) {}
      }, 250);
    } else {
      map.setView([center.lat, center.lng], defaultZoom);
      setTimeout(() => {
        try { map.invalidateSize(); } catch (_) {}
      }, 150);
    }
  }, [mapLoaded, itineraryData]);

  // Update map markers and fly-to view dynamically based on active day/activity
  useEffect(() => {
    if (!mapInstance || !itineraryData) return;
    const L = (window as any).L;
    if (!L) return;

    setTimeout(() => {
      try { mapInstance.invalidateSize(); } catch (_) {}
    }, 100);

    const center = getDestinationCenter();
    const currentMarkers: any[] = [];

    const customIcon = L.divIcon({
      className: 'custom-map-icon',
      html: `<div class="map-pulse-dot"></div>`,
      iconSize: [20, 20],
      iconAnchor: [10, 10]
    });

    const activeIcon = L.divIcon({
      className: 'custom-map-icon active',
      html: `<div class="map-pulse-dot active"></div>`,
      iconSize: [26, 26],
      iconAnchor: [13, 13]
    });

    // Safely parse day numbers
    const dayLocations = (itineraryData.map_locations || []).filter((loc: any, idx: number) => {
      let dayNum: number | null = null;
      if (typeof loc.day === 'number') {
        dayNum = loc.day;
      } else if (loc.day) {
        const match = String(loc.day).match(/\d+/);
        if (match) dayNum = parseInt(match[0], 10);
      }
      if (dayNum !== null) {
        return dayNum === activeDayIdx + 1;
      }
      return idx === activeDayIdx;
    });

    if (dayLocations.length > 0) {
      const latLngs: [number, number][] = [];

      dayLocations.forEach((loc: any, idx: number) => {
        const lat = (typeof loc.lat === 'number' && loc.lat !== 0) ? loc.lat : (center.lat + (idx * 0.012 - 0.006));
        const lng = (typeof loc.lng === 'number' && loc.lng !== 0) ? loc.lng : (center.lng + (idx * 0.012 - 0.006));
        latLngs.push([lat, lng]);

        let isFocused = false;
        if (activeActivityName) {
          const actNorm = activeActivityName.toLowerCase();
          const nameNorm = String(loc.name || '').toLowerCase();
          isFocused = nameNorm.includes(actNorm) || actNorm.includes(nameNorm) ||
                      nameNorm.split(' ').some(w => w.length > 3 && actNorm.includes(w));
          if (!isFocused && itineraryData.days[activeDayIdx]?.activities) {
            const actIdx = itineraryData.days[activeDayIdx].activities.indexOf(activeActivityName);
            if (actIdx !== -1 && actIdx === idx) {
              isFocused = true;
            }
          }
        } else {
          isFocused = idx === 0;
        }

        const marker = L.marker([lat, lng], { 
          icon: isFocused ? activeIcon : customIcon,
          zIndexOffset: isFocused ? 1000 : 100 
        }).bindPopup(
          `<div style="font-family:sans-serif;padding:3px 4px;min-width:140px;">
             <strong style="color:#0E0B1F;font-size:13px;display:block;margin-bottom:2px;">${loc.name}</strong>
             <span style="color:#E87C5A;font-weight:600;font-size:11px;">Day ${activeDayIdx + 1} • Stop ${idx + 1}</span>
           </div>`,
          { closeButton: false, offset: [0, -6] }
        );

        marker.addTo(mapInstance);
        currentMarkers.push(marker);

        if (isFocused) {
          marker.openPopup();
          mapInstance.flyTo([lat, lng], 14, {
            animate: true,
            duration: 0.8,
            easeLinearity: 0.3
          });
        }

        marker.on('click', () => {
          setActiveActivityName(loc.name);
        });
      });

      if (!activeActivityName && latLngs.length > 1) {
        try {
          const bounds = L.latLngBounds(latLngs);
          mapInstance.fitBounds(bounds, { padding: [50, 50], maxZoom: 14, animate: true });
        } catch (_) {}
      }
    } else {
      mapInstance.flyTo([center.lat, center.lng], 12, {
        animate: true,
        duration: 0.8,
        easeLinearity: 0.3
      });
    }

    return () => {
      currentMarkers.forEach(m => {
        try { mapInstance.removeLayer(m); } catch (_) {}
      });
    };
  }, [mapInstance, itineraryData, activeDayIdx, activeActivityName]);

  // Unified day selection handler to update index and reset activity focus
  const handleDaySelect = (idx: number) => {
    setActiveActivityName(null);
    setActiveDayIdx(idx);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09070F] text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#E87C5A]"></div>
          <p className="text-sm text-[var(--text-secondary)]">Retrieving itinerary details...</p>
        </div>
      </div>
    );
  }

  if (!itinerary || !itineraryData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09070F] text-white p-4">
        <div className="max-w-md text-center p-8 bg-[#151221] border border-red-500/20 rounded-3xl shadow-xl">
          <h1 className="text-2xl font-bold text-red-500 mb-2">Itinerary Not Found</h1>
          <p className="text-[#949BA4] text-sm mb-6">The sharing token is invalid or has expired.</p>
          <a href="/" className="inline-block px-6 py-2.5 rounded-xl font-medium bg-[#E87C5A] hover:bg-[#d66c4c] transition-colors text-sm">
            Go to TripEvo Home
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09070F] text-[#E4E6EB] relative overflow-x-hidden font-['DM_Sans']">
      
      {/* ─── NAVIGATION NAVBAR ─── */}
      <nav className="h-20 px-8 border-b border-[#242132] flex items-center justify-between bg-[#0E0C1A]/80 backdrop-blur-md sticky top-0 z-[500] no-print">
        <a href="/" className="text-xl font-bold tracking-widest text-white flex items-center gap-1 hover:opacity-95 transition-opacity">
          TripEvo<span className="w-1.5 h-1.5 rounded-full bg-[#E87C5A]" />
        </a>
        <div className="flex items-center gap-4">
          <button
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition-all hover:scale-[1.02] border-none cursor-pointer"
            style={{ background: 'linear-gradient(135deg, #242132 0%, #151221 100%)', border: '1px solid rgba(255,255,255,0.11)' }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="8 17 12 21 16 17"></polyline>
              <line x1="12" y1="12" x2="12" y2="21"></line>
              <path d="M20.88 18.09A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.29"></path>
            </svg>
            Download PDF
          </button>
          <AuthButton />
        </div>
      </nav>

      {/* ─── HERO CO-PLANNING HEADER ─── */}
      <section className="relative pt-12 pb-6 px-6 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row items-center md:items-start justify-between gap-6 p-8 bg-[#151221]/40 border border-[#242132] rounded-[32px] backdrop-blur-sm shadow-[0_12px_40px_rgba(0,0,0,0.3)]">
          <div className="text-center md:text-left">
            <span className="inline-block bg-[#E87C5A]/10 text-[#E87C5A] text-xs font-bold px-3 py-1 rounded-full mb-3 uppercase tracking-wider">
              Collaborative Sandbox
            </span>
            <h1 className="text-3xl md:text-4xl font-semibold text-white tracking-tight mb-2">
              Shared Journey to <em>{itinerary.destination}</em>
            </h1>
            <p className="text-sm text-[#949BA4] max-w-xl">
              Anyone with this link can cast votes on activities to build the perfect travel plan. Changes synchronize in real-time.
            </p>
          </div>
          <div className="flex flex-col gap-2 w-full md:w-auto shrink-0 bg-[#1D1B2B]/60 p-4 border border-[#2B293F] rounded-2xl text-center md:text-left">
            <span className="text-[11px] font-bold text-[#E87C5A] uppercase tracking-wider">Session Active</span>
            <div className="flex items-center gap-2 justify-center md:justify-start">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-xs text-[#E4E6EB] font-medium">Synced via Supabase Realtime</span>
            </div>
            <span className="text-[10px] text-[#80848E] mt-1">Voting as Guest: {voterSessionId.substring(0, 10)}...</span>
          </div>
        </div>
      </section>

      {/* ─── MAIN TIMELINE GRID ─── */}
      <section className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left: Day timeline */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {itineraryData.days.map((day, dayIdx) => {
              const isActive = dayIdx === activeDayIdx;
              return (
                <div 
                  key={dayIdx} 
                  className={`bg-[#151221]/30 border rounded-[24px] p-6 transition-all duration-300 ${
                    isActive ? 'border-[#E87C5A] bg-[#151221]/50' : 'border-[#242132] hover:border-[#343147]'
                  }`}
                  onClick={() => handleDaySelect(dayIdx)}
                >
                  <div className="flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center bg-[#E87C5A] text-white font-bold text-sm shrink-0">
                      {day.day}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between items-start mb-1">
                        <h3 className="text-lg font-bold text-white leading-tight">{day.title}</h3>
                        <span className="text-xs text-[#80848E] font-medium bg-[#1C1A27] px-2 py-1 rounded">
                          {day.day_budget_est ? `₹${day.day_budget_est}` : 'Dynamic'}
                        </span>
                      </div>
                      <p className="text-sm text-[#949BA4] mb-5 leading-relaxed">{day.desc}</p>
                      
                      {/* Activities List */}
                      <div className="flex flex-col gap-4 relative pl-4 border-l border-[#E87C5A]/20">
                        {day.activities.map((act, actIdx) => {
                          const key = `day_${dayIdx}_act_${actIdx}`;
                          const timeLabel = actIdx === 0 ? "Morning (9:00 AM)" : actIdx === 1 ? "Afternoon (1:30 PM)" : "Evening (7:00 PM)";
                          const currentVote = votes[key] || { up: 0, down: 0, userVote: null };
                          const netScore = currentVote.up - currentVote.down;
                          const isActActive = activeActivityName && (
                            act.toLowerCase().includes(activeActivityName.toLowerCase()) ||
                            activeActivityName.toLowerCase().includes(act.toLowerCase())
                          );

                          return (
                            <div
                              key={actIdx}
                              onClick={() => setActiveActivityName(act)}
                              className={`relative flex items-center justify-between gap-4 bg-[#1E1C2E]/40 border rounded-2xl p-4 shadow-sm group transition-all duration-300 cursor-pointer ${
                                isActActive
                                  ? 'border-[#E87C5A] shadow-[0_0_12px_rgba(232,124,90,0.15)] bg-[#1E1C2E]/70'
                                  : 'border-[#2B293F] hover:border-[#E87C5A]/40'
                              }`}
                            >
                              <div className="absolute -left-[21px] top-5 w-2.5 h-2.5 rounded-full bg-[#E87C5A] border-2 border-[#09070F]" />
                              
                              <div className="flex-1 min-w-0">
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#E87C5A] mb-1">{timeLabel}</span>
                                <span className="text-sm text-[#E4E6EB] leading-tight block pr-2">{act}</span>
                              </div>

                              {/* Voting Interface */}
                              <div className="flex items-center gap-1.5 bg-[#141221] border border-[#242132] p-1.5 rounded-xl self-center shrink-0">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    castVote(dayIdx, actIdx, 'up');
                                  }}
                                  className={`p-1.5 rounded-lg transition-all ${
                                    currentVote.userVote === 'up'
                                      ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                                      : 'text-[#80848E] hover:text-white hover:bg-[#1E1C2E]'
                                  }`}
                                  title="Upvote Activity"
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="18 15 12 9 6 15"></polyline>
                                  </svg>
                                </button>
                                
                                <span className={`text-xs font-bold px-1 min-w-[20px] text-center ${
                                  netScore > 0 ? 'text-emerald-500' : netScore < 0 ? 'text-rose-500' : 'text-[#80848E]'
                                }`}>
                                  {netScore > 0 ? `+${netScore}` : netScore}
                                </span>

                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    castVote(dayIdx, actIdx, 'down');
                                  }}
                                  className={`p-1.5 rounded-lg transition-all ${
                                    currentVote.userVote === 'down'
                                      ? 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                                      : 'text-[#80848E] hover:text-white hover:bg-[#1E1C2E]'
                                  }`}
                                  title="Downvote Activity"
                                >
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="6 9 12 15 18 9"></polyline>
                                  </svg>
                                </button>
                              </div>

                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-between mt-4 pt-3 border-t border-[#242132] text-xs text-[#80848E]">
                        <span className="flex items-center gap-1">
                          <span>{day.weather_emoji || '☀️'}</span>
                          <span>{weather?.forecast[dayIdx]?.condition || 'Clear Sky'}</span>
                        </span>
                        <span>Day total est: ₹{day.day_budget_est || '8,500'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right: Map & Weather Forecasts */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            
            {/* Real Map Box */}
            <div className="bg-[#151221]/30 border border-[#242132] rounded-[32px] p-6 relative overflow-hidden">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"></polygon>
                  <line x1="9" y1="3" x2="9" y2="18"></line>
                  <line x1="15" y1="6" x2="15" y2="21"></line>
                </svg>
                Geocoded Trip Route
              </h3>
              
              <div style={{ height: '360px', width: '100%', position: 'relative', overflow: 'hidden', borderRadius: '20px' }}>
                <div id="shared-map" style={{ width: '100%', height: '100%' }} />
                {!mapLoaded && (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#09070F]/90 z-10 text-xs text-[#80848E]">
                    Initializing Leaflet Map Engine...
                  </div>
                )}
              </div>
            </div>

            {/* Weather Box */}
            {weather && (
              <div className="bg-[#151221]/30 border border-[#242132] rounded-[32px] p-6">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-sm font-semibold text-white">7-Day Real weather forecast</h3>
                  <span className="text-xs text-[#80848E]">{weather.locationName}, {weather.country}</span>
                </div>

                {weather.alertMessage && (
                  <div className="bg-amber-500/10 border border-amber-500/20 text-amber-500 text-xs p-3 rounded-xl mb-4 leading-relaxed">
                    <strong>Reschedule Alert:</strong> {weather.alertMessage}
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  {weather.forecast.map((wDay, idx) => {
                    const isSelected = idx === activeDayIdx;
                    return (
                      <div 
                        key={idx} 
                        className={`flex items-center justify-between p-3 border rounded-xl transition-all ${
                          isSelected 
                            ? 'border-[#E87C5A] bg-[#E87C5A]/5' 
                            : 'border-[#242132] bg-[#1C1A27]/20'
                        }`}
                      >
                        <span className="text-xs font-semibold text-white w-20">{wDay.dayName}</span>
                        <span className="text-lg">{wDay.emoji}</span>
                        <span className="text-xs text-[#949BA4] w-24 text-right">{wDay.condition}</span>
                        <span className="text-xs font-bold text-white w-12 text-right">{wDay.temp}°C</span>
                        <span className="text-[10px] text-[#80848E] w-12 text-right">{wDay.precipChance}% rain</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Budget Tracker Widget */}
            <div className="bg-[#151221]/30 border border-[#242132] rounded-[32px] p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-sm font-semibold text-white">Trip Budget Tracker</h3>
                <span className="text-xs font-bold text-[#E87C5A]">₹{itineraryData.total_budget || '58,400'}</span>
              </div>
              
              <div className="mb-4">
                <div className="flex justify-between text-xs text-[#80848E] mb-1">
                  <span>Budget Used</span>
                  <span>{itineraryData.budget_usage_pct || 75}% Used</span>
                </div>
                <div className="w-full h-1.5 bg-[#242132] rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-[#E87C5A] to-[#D4A853] rounded-full" 
                    style={{ width: `${itineraryData.budget_usage_pct || 75}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {itineraryData.budget_categories?.map((cat, idx) => (
                  <div key={idx} className="flex justify-between items-center text-xs p-2.5 bg-[#1C1A27]/20 border border-[#242132] rounded-lg">
                    <span className="text-[#949BA4]">{cat.name}</span>
                    <span className="text-white font-semibold">₹{cat.amount}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>

        </div>
      </section>

      {/* ─── LIVE GROUP CO-PLANNING CHAT ─── */}
      <section className="max-w-7xl mx-auto px-6 pb-20 no-print">
        <CollabChat
          messages={chatMessages}
          onSendMessage={handleSendCollabMessage}
          onVote={handleVoteCollabMessage}
          onAddToItinerary={handleAddCollabActivityToItinerary}
          roomCode={activeRoomCode}
          destination={itinerary?.destination || 'Expedition'}
          days={itineraryData?.days?.map(d => ({
            day: d.day,
            title: d.title,
            activities: d.activities
          })) || []}
          activePlannersCount={activePlanners}
          currentUserId={currentUserId}
          currentUserName={chatGuestName}
          onChangeUserName={handleChangeUserName}
          collabLinkCopied={collabLinkCopied}
          onCopyLink={handleCopyCollabLink}
        />
      </section>

      {/* ─── FOOTER ─── */}
      <footer className="mt-8 border-t border-[#242132] py-8 px-8 flex flex-col md:flex-row justify-between items-center gap-4 bg-[#0E0C1A] no-print">
        <div className="text-md font-bold tracking-widest text-white">TripEvo</div>
        <div className="text-xs text-[#80848E]">© 2026 TripEvo. Real-time travel co-planning dashboard.</div>
      </footer>
    </div>
  );
}
