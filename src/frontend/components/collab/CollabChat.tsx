import React, { useState, useRef, useEffect } from 'react';

export interface ChatMessage {
  id: string;
  senderId?: string;
  sender: string;
  avatarClass?: string;
  avatarColor?: string;
  text: string;
  timestamp: string;
  channelId?: string;
  isSuggestion?: boolean;
  dayAssociation?: number;
  votes?: number;
  upvotes?: number;
  downvotes?: number;
  voters?: Record<string, 'up' | 'down'>;
  userVoted?: 'up' | 'down' | null;
  addedToItinerary?: boolean;
  reactions?: Record<string, number>;
}

/**
 * Generates a clean, destination-scoped room code (e.g. MANALI-SJOYWH, GOA-8X4K2M, PARIS-K9F2M1)
 * ensuring every single trip across the platform gets an isolated, dedicated collaborative chat room.
 */
export function generateTripRoomCode(destinationName?: string, tripIdentifier?: string): string {
  const cleanDest = (destinationName || '')
    .trim()
    .split(/[\s,]+/)[0]
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  const prefix = cleanDest.length >= 2 ? cleanDest.slice(0, 6) : 'TRIP';

  let suffix = '';
  if (tripIdentifier) {
    const cleanId = tripIdentifier.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    suffix = cleanId.length >= 6 ? cleanId.slice(0, 6) : cleanId;
  }
  if (!suffix || suffix.length < 3) {
    suffix = Math.random().toString(36).substring(2, 8).toUpperCase();
  }
  return `${prefix}-${suffix}`;
}

interface CollabChatProps {
  messages: ChatMessage[];
  onSendMessage: (text: string, isProposal: boolean, day: number, channelId: string) => void;
  onVote: (messageId: string, direction: 'up' | 'down') => void;
  onAddToItinerary?: (messageId: string, activityName: string, day: number) => void;
  roomCode?: string;
  destination?: string;
  days?: { day: number; title: string; activities: string[] }[];
  activePlannersCount?: number;
  currentUserId?: string;
  currentUserName?: string;
  onChangeUserName?: (name: string) => void;
  shareUrl?: string;
  collabLinkCopied?: boolean;
  onCopyLink?: () => void;
  onLeave?: () => void;
}

export default function CollabChat({
  messages,
  onSendMessage,
  onVote,
  onAddToItinerary,
  roomCode = 'TEVE-ROOM',
  destination = 'Trip',
  days = [],
  activePlannersCount = 1,
  currentUserId = '',
  currentUserName = 'You',
  onChangeUserName,
  collabLinkCopied,
  onCopyLink,
  onLeave
}: CollabChatProps) {
  const [input, setInput] = useState('');
  const [activeDayFilter, setActiveDayFilter] = useState<'all' | 'polls' | number>('all');
  const [isProposalMode, setIsProposalMode] = useState(false);
  const [targetDay, setTargetDay] = useState(1);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(currentUserName);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef<number>(messages.length);

  // Auto-scroll ONLY inside the chat container when new messages arrive (never scroll the outer page on mount)
  useEffect(() => {
    if (messages.length > prevMsgCountRef.current && messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
    prevMsgCountRef.current = messages.length;
  }, [messages.length]);

  // Filter messages based on active travel day ribbon
  const filteredMessages = messages.filter(msg => {
    if (activeDayFilter === 'all') return true;
    if (activeDayFilter === 'polls') return msg.isSuggestion;
    if (typeof activeDayFilter === 'number') {
      return msg.dayAssociation === activeDayFilter || msg.channelId === `day-${activeDayFilter}` || msg.channelId === 'all';
    }
    return true;
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const channelId = typeof activeDayFilter === 'number' ? `day-${activeDayFilter}` : 'all';
    onSendMessage(input.trim(), isProposalMode, targetDay, channelId);
    setInput('');
    setIsProposalMode(false);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    if (nameInput.trim()) {
      onChangeUserName?.(nameInput.trim());
    }
    setIsEditingName(false);
  };

  const getInitials = (name: string) => (name || 'Y').slice(0, 2).toUpperCase();

  const isOutgoing = (msg: ChatMessage) => {
    if (msg.senderId && currentUserId) {
      return msg.senderId === currentUserId;
    }
    const s = (msg.sender || '').toLowerCase().trim();
    const curr = (currentUserName || '').toLowerCase().trim();
    return s === curr || s === 'you' || s.includes('(you)');
  };

  // Avatar colors palette for different collaborators
  const getAvatarBg = (sender: string) => {
    const colors = [
      'bg-gradient-to-tr from-[#007AFF] to-[#5856D6]',
      'bg-gradient-to-tr from-[#FF9500] to-[#FF2D55]',
      'bg-gradient-to-tr from-[#34C759] to-[#30B0C7]',
      'bg-gradient-to-tr from-[#AF52DE] to-[#5856D6]',
      'bg-gradient-to-tr from-[#E87C5A] to-[#D4A853]'
    ];
    let hash = 0;
    for (let i = 0; i < sender.length; i++) hash += sender.charCodeAt(i);
    return colors[hash % colors.length];
  };

  return (
    <div className="w-full max-w-4xl mx-auto rounded-[32px] overflow-hidden border border-white/10 shadow-[0_24px_70px_rgba(0,0,0,0.5)] bg-[#161618]/95 backdrop-blur-2xl font-['-apple-system',BlinkMacSystemFont,'SF_Pro_Text','DM_Sans',sans-serif] text-white flex flex-col h-[660px]">
      
      {/* ─── 1. iMessage Group Travel Header ─── */}
      <div className="px-6 py-3.5 bg-[#1F1F23]/80 border-b border-white/10 flex items-center justify-between flex-shrink-0 backdrop-blur-md">
        
        {/* Left: Stacked Avatars & Group Details */}
        <div className="flex items-center gap-3.5">
          {/* Overlapping travel crew avatar cluster */}
          <div className="flex items-center -space-x-2.5">
            <div className="w-9 h-9 rounded-full ring-2 ring-[#1F1F23] bg-gradient-to-tr from-[#007AFF] to-[#5856D6] flex items-center justify-center text-xs font-bold shadow-md">
              {getInitials(currentUserName)}
            </div>
            <div className="w-9 h-9 rounded-full ring-2 ring-[#1F1F23] bg-gradient-to-tr from-[#FF9500] to-[#FF2D55] flex items-center justify-center text-xs font-bold shadow-md">
              TR
            </div>
            <div className="w-9 h-9 rounded-full ring-2 ring-[#1F1F23] bg-gradient-to-tr from-[#34C759] to-[#30B0C7] flex items-center justify-center text-[11px] font-bold shadow-md">
              +1
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-white text-base leading-tight tracking-tight">
                {destination} Expedition Crew
              </h3>
              <span className="text-xs">✈️</span>
            </div>
            <div className="text-[11px] text-[#8E8E93] flex items-center gap-2 mt-0.5">
              <span className="flex items-center gap-1 font-mono text-[10px] bg-white/5 px-2 py-0.5 rounded-full border border-white/5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#34C759] animate-pulse" />
                Room: <strong className="text-white ml-0.5">{roomCode}</strong>
              </span>
              <span>•</span>
              <span>{activePlannersCount} Travelers Active</span>
            </div>
          </div>
        </div>

        {/* Right: iOS Action Buttons */}
        <div className="flex items-center gap-2">
          {onCopyLink && (
            <button
              type="button"
              onClick={onCopyLink}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer border flex items-center gap-1.5 shadow-sm ${
                collabLinkCopied
                  ? 'bg-[#34C759] text-white border-[#34C759]'
                  : 'bg-[#007AFF] hover:bg-[#0062CC] text-white border-transparent'
              }`}
            >
              <span>{collabLinkCopied ? '✓ Copied' : '🔗 Invite'}</span>
            </button>
          )}

          {/* User Name Pill / Quick Switcher */}
          {isEditingName ? (
            <form onSubmit={handleSaveName} className="flex items-center">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onBlur={handleSaveName}
                autoFocus
                className="w-24 px-2 py-1 text-xs bg-[#2C2C2E] text-white rounded-full outline-none border border-[#007AFF]"
              />
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingName(true)}
              title="Click to change your display name"
              className="px-2.5 py-1 rounded-full text-xs bg-[#2C2C2E] hover:bg-[#3A3A3C] text-[#EBEBF5] border border-white/10 transition-colors cursor-pointer flex items-center gap-1"
            >
              <span className="text-[10px] text-[#8E8E93]">As:</span>
              <span className="font-semibold">{currentUserName}</span>
              <span className="text-[9px] text-[#8E8E93]">✎</span>
            </button>
          )}

          {onLeave && (
            <button
              type="button"
              onClick={onLeave}
              title="Leave trip chat"
              className="w-8 h-8 rounded-full bg-[#2C2C2E] hover:bg-rose-500/20 hover:text-rose-400 text-[#8E8E93] flex items-center justify-center transition-colors border border-white/5 cursor-pointer text-xs"
            >
              ✕
            </button>
          )}
        </div>

      </div>

      {/* ─── 2. Travel Itinerary Ribbon (Day Selector) ─── */}
      <div className="px-5 py-2.5 bg-[#1C1C1E] border-b border-white/5 flex items-center gap-2 overflow-x-auto scrollbar-none flex-shrink-0">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#8E8E93] mr-1 flex items-center gap-1 flex-shrink-0">
          <span>📅</span> Filter:
        </span>

        {/* All Messages */}
        <button
          type="button"
          onClick={() => setActiveDayFilter('all')}
          className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border ${
            activeDayFilter === 'all'
              ? 'bg-white text-black border-white shadow-sm'
              : 'bg-[#2C2C2E] text-[#8E8E93] hover:text-white border-white/5'
          }`}
        >
          All Activity ({messages.length})
        </button>

        {/* Proposals Only */}
        <button
          type="button"
          onClick={() => setActiveDayFilter('polls')}
          className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border flex items-center gap-1 ${
            activeDayFilter === 'polls'
              ? 'bg-[#FF9500] text-black border-[#FF9500] font-bold shadow-sm'
              : 'bg-[#2C2C2E] text-[#8E8E93] hover:text-white border-white/5'
          }`}
        >
          <span>🗳️</span>
          <span>Voted Spots</span>
          <span className="text-[10px] opacity-80">
            ({messages.filter(m => m.isSuggestion).length})
          </span>
        </button>

        {/* Day-by-Day Travel Pills */}
        {days.map(d => (
          <button
            key={d.day}
            type="button"
            onClick={() => {
              setActiveDayFilter(d.day);
              setTargetDay(d.day);
            }}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer border flex items-center gap-1.5 ${
              activeDayFilter === d.day
                ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-sm'
                : 'bg-[#2C2C2E] text-[#8E8E93] hover:text-white border-white/5'
            }`}
          >
            <span>Day {d.day}</span>
            <span className="text-[10px] text-white/50 truncate max-w-[90px]">
              {d.title}
            </span>
          </button>
        ))}
      </div>

      {/* ─── 3. Authentic iMessage Conversation Stream ─── */}
      <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5 bg-gradient-to-b from-[#161618] to-[#121214]">
        
        {/* Date / Trip Intro Stamp */}
        <div className="flex justify-center my-2">
          <div className="px-3 py-1 rounded-full bg-white/5 border border-white/5 text-[11px] font-medium text-[#8E8E93] tracking-wide">
            {destination} • Group Expedition Chat
          </div>
        </div>

        {filteredMessages.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-[#8E8E93]">
            <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center text-2xl mb-3">
              ✈️
            </div>
            <div className="text-sm font-bold text-white mb-1">No messages in this view yet</div>
            <div className="text-xs max-w-xs text-[#8E8E93]">
              Pitch an activity or type a message below to start co-planning with your crew!
            </div>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const outgoing = isOutgoing(msg);

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${outgoing ? 'items-end' : 'items-start'} group transition-all`}
              >
                {/* Sender name for incoming messages */}
                {!outgoing && (
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <span className="text-[11px] font-semibold text-[#8E8E93]">
                      {msg.sender}
                    </span>
                    <span className="text-[9px] text-[#636366]">
                      {msg.timestamp}
                    </span>
                  </div>
                )}

                {/* ─── CARD 1: Travel Boarding Pass / Activity Proposal Card ─── */}
                {msg.isSuggestion ? (
                  <div className={`relative max-w-sm sm:max-w-md rounded-2xl p-4 shadow-xl border overflow-hidden transition-all ${
                    outgoing
                      ? 'bg-gradient-to-br from-[#1C2C4E] to-[#162038] border-[#007AFF]/40 rounded-br-sm'
                      : 'bg-gradient-to-br from-[#242428] to-[#1C1C1E] border-white/10 rounded-bl-sm'
                  }`}>
                    {/* Boarding Pass Header Ribbon */}
                    <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-dashed border-white/15">
                      <div className="flex items-center gap-2">
                        <span className="text-sm">📍</span>
                        <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF9500]">
                          Day {msg.dayAssociation || 1} Activity Pitch
                        </span>
                      </div>
                      {msg.addedToItinerary && (
                        <span className="text-[10px] font-bold bg-[#34C759]/20 text-[#34C759] border border-[#34C759]/40 px-2 py-0.5 rounded-full flex items-center gap-1">
                          ✓ On Live Itinerary
                        </span>
                      )}
                    </div>

                    {/* Proposed Activity Title */}
                    <div className="text-white text-base font-bold mb-3.5 leading-snug tracking-tight">
                      {msg.text}
                    </div>

                    {/* Voting Tapbacks + Add to Itinerary Button */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                      {/* Separate Upvote & Downvote counts */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onVote(msg.id, 'up')}
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all border cursor-pointer ${
                            msg.userVoted === 'up'
                              ? 'bg-[#34C759]/25 text-[#34C759] border-[#34C759]/50 shadow-sm ring-1 ring-[#34C759]/40'
                              : 'bg-white/5 hover:bg-white/10 text-white/80 border-white/10'
                          }`}
                          title="Upvote activity proposal"
                        >
                          <span>👍</span>
                          <span className="font-mono text-xs">{msg.upvotes || 0}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onVote(msg.id, 'down')}
                          className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold transition-all border cursor-pointer ${
                            msg.userVoted === 'down'
                              ? 'bg-rose-500/25 text-rose-400 border-rose-500/50 shadow-sm ring-1 ring-rose-500/40'
                              : 'bg-white/5 hover:bg-white/10 text-white/50 border-white/10'
                          }`}
                          title="Downvote activity proposal"
                        >
                          <span>👎</span>
                          <span className="font-mono text-xs">{msg.downvotes || 0}</span>
                        </button>
                      </div>

                      {/* 1-Click Sync to Itinerary & Map */}
                      {onAddToItinerary && (
                        <button
                          type="button"
                          onClick={() => onAddToItinerary(msg.id, msg.text, msg.dayAssociation || 1)}
                          disabled={msg.addedToItinerary}
                          className={`text-xs px-3.5 py-1.5 rounded-full font-bold transition-all flex items-center gap-1 border-none cursor-pointer ${
                            msg.addedToItinerary
                              ? 'bg-[#34C759]/15 text-[#34C759] cursor-default'
                              : 'bg-gradient-to-r from-[#007AFF] to-[#0A84FF] hover:brightness-110 text-white shadow-md hover:scale-105 active:scale-95'
                          }`}
                        >
                          <span>{msg.addedToItinerary ? '✓ In Live Trip' : '+ Add to Itinerary'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  /* ─── CARD 2: Chat Message Bubble with Reactions ─── */
                  <div className="flex flex-col group/bubble max-w-[85%] sm:max-w-md">
                    <div
                      className={`px-4 py-2.5 rounded-2xl text-[14.5px] leading-relaxed shadow-md break-words ${
                        outgoing
                          ? 'bg-[#007AFF] text-white rounded-br-xs'
                          : 'bg-[#2C2C2E] text-[#F2F2F7] rounded-bl-xs border border-white/5'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {/* Separate Upvote & Downvote reaction pills */}
                    <div className={`flex items-center gap-1.5 mt-1 ${outgoing ? 'justify-end pr-0.5' : 'justify-start pl-0.5'}`}>
                      <button
                        type="button"
                        onClick={() => onVote(msg.id, 'up')}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition-all border cursor-pointer ${
                          msg.userVoted === 'up'
                            ? 'bg-[#34C759]/25 text-[#34C759] border-[#34C759]/50 shadow-sm'
                            : 'bg-white/5 hover:bg-white/10 text-white/70 border-white/10'
                        }`}
                        title="Upvote message"
                      >
                        <span>👍</span>
                        <span className="font-mono text-[11px]">{msg.upvotes || 0}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onVote(msg.id, 'down')}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition-all border cursor-pointer ${
                          msg.userVoted === 'down'
                            ? 'bg-rose-500/25 text-rose-400 border-rose-500/50 shadow-sm'
                            : 'bg-white/5 hover:bg-white/10 text-white/50 border-white/10'
                        }`}
                        title="Downvote message"
                      >
                        <span>👎</span>
                        <span className="font-mono text-[11px]">{msg.downvotes || 0}</span>
                      </button>
                      
                      {outgoing && (
                        <span className="text-[10px] text-[#8E8E93] ml-1 font-medium">
                          {msg.timestamp} • Delivered
                        </span>
                      )}
                    </div>
                  </div>
                )}

              </div>
            );
          })
        )}
        {/* Removed outer scroll anchor */}
      </div>

      {/* ─── 4. iMessage Style Travel Input Bar ─── */}
      <div className="p-3.5 sm:p-4 bg-[#1F1F23]/90 border-t border-white/10 backdrop-blur-xl">
        
        {/* Quick Travel Suggestion Tags */}
        <div className="flex items-center gap-2 mb-2.5 overflow-x-auto scrollbar-none pb-0.5">
          <button
            type="button"
            onClick={() => setIsProposalMode(!isProposalMode)}
            className={`px-3 py-1 rounded-full text-xs font-bold transition-all cursor-pointer border flex items-center gap-1.5 flex-shrink-0 ${
              isProposalMode
                ? 'bg-[#FF9500] text-black border-[#FF9500] shadow-sm'
                : 'bg-[#2C2C2E] hover:bg-[#3A3A3C] text-[#EBEBF5] border-white/10'
            }`}
          >
            <span>📍</span>
            <span>{isProposalMode ? 'Pitching Stop (Active)' : 'Pitch Stop for Itinerary'}</span>
          </button>

          {isProposalMode && (
            <div className="flex items-center gap-1 bg-[#2C2C2E] px-3 py-1 rounded-full border border-[#FF9500]/50 text-xs flex-shrink-0">
              <span className="text-[#8E8E93]">Target:</span>
              <select
                value={targetDay}
                onChange={(e) => setTargetDay(Number(e.target.value))}
                className="bg-transparent text-white text-xs font-bold outline-none cursor-pointer border-none"
              >
                {(days.length > 0 ? days : [{ day: 1 }, { day: 2 }, { day: 3 }, { day: 4 }, { day: 5 }]).map(d => (
                  <option key={d.day} value={d.day} className="bg-[#1C1C1E] text-white">
                    Day {d.day}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Quick Idea Chips */}
          <button
            type="button"
            onClick={() => {
              setIsProposalMode(true);
              setInput('Sunset cocktails & scenic dinner');
            }}
            className="px-2.5 py-1 rounded-full text-[11px] bg-white/5 hover:bg-white/10 text-[#8E8E93] hover:text-white transition-colors cursor-pointer border border-white/5 flex-shrink-0 whitespace-nowrap"
          >
            🍸 Sunset Cocktails
          </button>
          <button
            type="button"
            onClick={() => {
              setIsProposalMode(true);
              setInput('Local street food & market exploration');
            }}
            className="px-2.5 py-1 rounded-full text-[11px] bg-white/5 hover:bg-white/10 text-[#8E8E93] hover:text-white transition-colors cursor-pointer border border-white/5 flex-shrink-0 whitespace-nowrap"
          >
            🍜 Street Food Walk
          </button>
          <button
            type="button"
            onClick={() => {
              setIsProposalMode(true);
              setInput('Morning temple visit & photography');
            }}
            className="px-2.5 py-1 rounded-full text-[11px] bg-white/5 hover:bg-white/10 text-[#8E8E93] hover:text-white transition-colors cursor-pointer border border-white/5 flex-shrink-0 whitespace-nowrap"
          >
            📸 Morning Sights
          </button>
        </div>

        {/* Input Form with iMessage Send Arrow */}
        <form onSubmit={handleSend} className="relative flex items-center gap-2">
          
          {/* Action '+' button */}
          <button
            type="button"
            onClick={() => setIsProposalMode(!isProposalMode)}
            title="Toggle Activity Pitch"
            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-lg transition-colors border-none cursor-pointer flex-shrink-0 ${
              isProposalMode ? 'bg-[#FF9500] text-black' : 'bg-[#2C2C2E] hover:bg-[#3A3A3C] text-white'
            }`}
          >
            {isProposalMode ? '✓' : '+'}
          </button>

          {/* Pill Input */}
          <div className="relative flex-1 flex items-center">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                isProposalMode
                  ? `Pitch an activity for Day ${targetDay}... (e.g. "Morning hike & cafe stop")`
                  : `Message ${destination} expedition crew...`
              }
              className={`w-full bg-[#2C2C2E] text-white rounded-full pl-4 pr-11 py-2.5 text-sm outline-none placeholder-[#8E8E93] transition-all border ${
                isProposalMode
                  ? 'border-[#FF9500] focus:ring-1 focus:ring-[#FF9500]'
                  : 'border-white/10 focus:border-[#007AFF]'
              }`}
            />

            {/* Blue iMessage Send Arrow button */}
            <button
              type="submit"
              disabled={!input.trim()}
              className="absolute right-1.5 w-7 h-7 rounded-full flex items-center justify-center bg-[#007AFF] text-white disabled:opacity-20 disabled:bg-[#3A3A3C] disabled:text-[#8E8E93] transition-all border-none cursor-pointer shadow-sm hover:scale-105 active:scale-95"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="5 12 12 5 19 12" />
              </svg>
            </button>
          </div>

        </form>

      </div>

    </div>
  );
}
