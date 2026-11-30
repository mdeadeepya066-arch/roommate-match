import React from 'react';
import {
  Bookmark,
  MapPin,
  MessageSquare,
  PhoneCall,
  UserPlus,
  Check,
} from 'lucide-react';
import { CompatibilityResult, ConnectionRecord, FlatListing } from '../types';
import { PropertyVisual } from './PropertyVisual';

interface ListingCardProps {
  listing: FlatListing;
  compatibility: CompatibilityResult;
  connection?: ConnectionRecord;
  isSaved: boolean;
  onToggleSave: (listingId: string) => void;
  onSelectListing: (listing: FlatListing) => void;
  onQuickConnect: (listing: FlatListing) => void;
  onOpenChat: (listing: FlatListing) => void;
  onStartMaskedCall: (listing: FlatListing) => void;
}

export const ListingCard: React.FC<ListingCardProps> = ({
  listing,
  compatibility,
  connection,
  isSaved,
  onToggleSave,
  onSelectListing,
  onQuickConnect,
  onOpenChat,
  onStartMaskedCall,
}) => {
  const lead = listing.roommates[0];
  const isConnected = Boolean(connection);

  return (
    <article className="group bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-violet-200 transition-all flex flex-col">
      {/* Image Section */}
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        <button
          type="button"
          onClick={() => onSelectListing(listing)}
          className="w-full h-full block text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-violet-700"
          aria-label={`View details for ${listing.title}`}
        >
          <PropertyVisual listing={listing} className="w-full h-full" />
        </button>

        {/* Bottom Scrim for Rent & Match Contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/80 via-slate-950/35 to-transparent"
        />

        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2 pointer-events-none">
          <div className="text-white">
            <p className="font-mono text-lg sm:text-xl font-bold tabular-nums leading-none">
              ₹{listing.rent.toLocaleString('en-IN')}
              <span className="text-xs font-sans font-normal text-slate-200">/mo</span>
            </p>
            <p className="text-[11px] text-slate-200 font-mono tabular-nums mt-1">
              Deposit ₹{listing.deposit.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="bg-white/95 backdrop-blur-sm text-slate-900 px-2.5 py-1 rounded-lg text-xs font-bold font-mono tabular-nums shadow-sm">
            <span className="text-violet-700">{compatibility.score}%</span> Match
          </div>
        </div>

        {/* Save Button */}
        <button
          type="button"
          onClick={() => onToggleSave(listing.id)}
          aria-label={isSaved ? 'Remove from saved flats' : 'Save flat'}
          aria-pressed={isSaved}
          className={`absolute top-3 right-3 min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer ${
            isSaved
              ? 'bg-violet-700 text-white'
              : 'bg-white/90 text-slate-700 hover:text-violet-700'
          }`}
        >
          <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Content Section */}
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          {/* Unboxed clean metadata line */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="inline-flex items-center gap-1 text-blue-900 font-semibold">
              <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              {listing.location}, {listing.city}
            </span>
            <span aria-hidden="true">·</span>
            <span>{listing.bhk}</span>
            <span aria-hidden="true">·</span>
            <span>{listing.furnishing}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {listing.availableRooms} {listing.availableRooms === 1 ? 'room' : 'rooms'} left
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelectListing(listing)}
            className="mt-2 text-left block w-full cursor-pointer"
          >
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 group-hover:text-violet-700 transition-colors line-clamp-2">
              {listing.title}
            </h3>
          </button>

          {/* Compatibility Reasons */}
          <div className="mt-3 pt-3 border-t border-slate-100">
            <p className="text-xs font-semibold text-violet-700">
              {compatibility.summaryLabel}
            </p>
            <p className="mt-1 text-xs text-slate-600 leading-relaxed line-clamp-2">
              {compatibility.reasons.join(' · ')}
            </p>
          </div>

          {/* Roommate summary */}
          {lead && (
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {lead.name}, {lead.age}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  {lead.organization} · {lead.foodPreference} · {lead.sleepingHabit}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Action Row */}
        <div className="mt-5 pt-3 border-t border-slate-100 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSelectListing(listing)}
            className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 hover:border-violet-300 hover:bg-violet-50/50 text-xs sm:text-sm font-semibold text-slate-800 transition-colors whitespace-nowrap cursor-pointer"
          >
            View Details
          </button>

          {isConnected ? (
            <button
              type="button"
              onClick={() => onOpenChat(listing)}
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Chat</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onQuickConnect(listing)}
              className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
            >
              {isConnected ? (
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>Connect</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onStartMaskedCall(listing)}
            aria-label={`Masked call with ${lead?.name || 'roommate'}`}
            className="min-w-[42px] min-h-[42px] rounded-xl border border-slate-200 hover:border-blue-900 hover:text-blue-900 text-slate-600 flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneCall className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
};
