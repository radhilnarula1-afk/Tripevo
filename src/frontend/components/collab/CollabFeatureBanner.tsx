import React, { useState } from 'react';

interface CollabFeatureBannerProps {
  onStartPlanning?: (userName: string) => void;
  onJoinRoom?: (roomCode: string, userName: string) => void;
  destination?: string;
  defaultUserName?: string;
}

export default function CollabFeatureBanner({
  onStartPlanning,
  onJoinRoom,
  destination,
  defaultUserName = 'You'
}: CollabFeatureBannerProps) {
  const [activeTab, setActiveTab] = useState<'create' | 'join'>('create');
  const [userName, setUserName] = useState(defaultUserName);
  const [roomCodeInput, setRoomCodeInput] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onStartPlanning?.(userName.trim() || 'You');
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCodeInput.trim()) return;
    onJoinRoom?.(roomCodeInput.trim().toUpperCase(), userName.trim() || 'You');
  };

  return (
    <section className="w-full py-16 px-6 bg-[var(--bg-alt)] border-t border-b border-[var(--border)] relative overflow-hidden font-['-apple-system',BlinkMacSystemFont,'SF_Pro_Text','DM_Sans',sans-serif]" id="collab-section">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/4 -translate-y-1/2 w-96 h-96 bg-[#007AFF]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-80 h-80 bg-[#FF9500]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-6xl mx-auto flex flex-col lg:flex-row items-center gap-12 lg:gap-16 relative z-10">
        
        {/* Left Side: Editorial Pitch */}
        <div className="flex-1 text-center lg:text-left">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold tracking-wider uppercase bg-[#007AFF]/15 text-[#007AFF] border border-[#007AFF]/30 mb-6">
            <span className="w-2 h-2 rounded-full bg-[#007AFF] animate-pulse" />
            iMessage for Group Travel
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-[var(--text-primary)] leading-tight tracking-tight mb-5 font-['Playfair_Display',serif]">
            Group Travel Planning <br />
            <span className="italic font-normal bg-gradient-to-r from-[#007AFF] via-[#5856D6] to-[#E87C5A] bg-clip-text text-transparent">
              Made Effortless
            </span>
          </h2>

          <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-xl mb-8 font-light">
            Feels like your favorite group iMessage, supercharged with travel superpowers. Filter by day, pitch secret spots, tap to vote with your crew, and sync approved activities directly onto your live itinerary and map.
          </p>

          {/* Value Highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
            <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--bg-glass)] border border-[var(--border)]">
              <span className="text-lg">💬</span>
              <div className="text-left">
                <div className="text-xs font-bold text-[var(--text-primary)]">Day Filtering</div>
                <div className="text-[10px] text-[var(--text-muted)]">Organized day-by-day</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--bg-glass)] border border-[var(--border)]">
              <span className="text-lg">🗳️</span>
              <div className="text-left">
                <div className="text-xs font-bold text-[var(--text-primary)]">Tapback Votes</div>
                <div className="text-[10px] text-[var(--text-muted)]">Live thumbs & reactions</div>
              </div>
            </div>
            <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-[var(--bg-glass)] border border-[var(--border)]">
              <span className="text-lg">📍</span>
              <div className="text-left">
                <div className="text-xs font-bold text-[var(--text-primary)]">1-Click Itinerary</div>
                <div className="text-[10px] text-[var(--text-muted)]">Adds to live map</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Sleek Apple-Style Action Card */}
        <div className="w-full lg:w-[420px] flex-shrink-0">
          <div className="bg-[#1C1C1E]/95 border border-white/10 rounded-[28px] p-6 sm:p-7 shadow-[0_20px_50px_rgba(0,0,0,0.4)] backdrop-blur-2xl relative">
            
            {/* Segmented Control */}
            <div className="flex p-1 rounded-full bg-[#2C2C2E] border border-white/5 mb-6">
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className={`flex-1 py-2 text-xs font-bold rounded-full transition-all cursor-pointer border-none ${
                  activeTab === 'create'
                    ? 'bg-[#007AFF] text-white shadow-md'
                    : 'bg-transparent text-[#8E8E93] hover:text-white'
                }`}
              >
                Create Trip Room
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('join')}
                className={`flex-1 py-2 text-xs font-bold rounded-full transition-all cursor-pointer border-none ${
                  activeTab === 'join'
                    ? 'bg-[#007AFF] text-white shadow-md'
                    : 'bg-transparent text-[#8E8E93] hover:text-white'
                }`}
              >
                Join with Code
              </button>
            </div>

            {activeTab === 'create' ? (
              <form onSubmit={handleCreate} className="flex flex-col gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-[#8E8E93] uppercase tracking-wider mb-1.5">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="e.g. Maya"
                    className="w-full px-4 py-3 rounded-2xl text-sm bg-[#2C2C2E] border border-white/10 text-white outline-none focus:border-[#007AFF] transition-colors"
                  />
                </div>

                <div className="p-3 rounded-2xl bg-[#2C2C2E]/60 border border-white/5 flex items-center justify-between text-xs text-[#8E8E93]">
                  <span>Expedition:</span>
                  <span className="font-bold text-white">{destination || 'Current Trip'}</span>
                </div>

                <button
                  type="submit"
                  className="w-full py-3.5 rounded-full font-bold text-sm text-white bg-gradient-to-r from-[#007AFF] to-[#0A84FF] hover:brightness-110 shadow-lg shadow-[#007AFF]/25 transition-all cursor-pointer border-none flex items-center justify-center gap-2"
                >
                  <span>Start Expedition Chat</span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              </form>
            ) : (
              <form onSubmit={handleJoin} className="flex flex-col gap-4">
                <div>
                  <label className="block text-[11px] font-bold text-[#8E8E93] uppercase tracking-wider mb-1.5">
                    Your Name
                  </label>
                  <input
                    type="text"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="e.g. Maya"
                    className="w-full px-4 py-3 rounded-2xl text-sm bg-[#2C2C2E] border border-white/10 text-white outline-none focus:border-[#007AFF] transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#8E8E93] uppercase tracking-wider mb-1.5">
                    Room Code
                  </label>
                  <input
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    placeholder="e.g. TEVE-8291"
                    className="w-full px-4 py-3 rounded-2xl text-sm font-mono tracking-wider bg-[#2C2C2E] border border-white/10 text-white outline-none focus:border-[#007AFF] transition-colors"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!roomCodeInput.trim()}
                  className="w-full py-3.5 rounded-full font-bold text-sm text-white bg-[#007AFF] hover:bg-[#0062CC] disabled:opacity-50 shadow-lg shadow-[#007AFF]/25 transition-all cursor-pointer border-none flex items-center justify-center gap-2"
                >
                  <span>Enter Room</span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                </button>
              </form>
            )}

            <div className="mt-4 pt-4 border-t border-white/10 text-center text-[11px] text-[#8E8E93]">
              Private & instant · Real-time sync across devices
            </div>

          </div>
        </div>

      </div>
    </section>
  );
}
