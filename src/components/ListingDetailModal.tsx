import React, { useState } from 'react';
import {
  X,
  MapPin,
  PhoneCall,
  MessageSquare,
  UserPlus,
  Flag,
  CheckCircle2,
} from 'lucide-react';
import { Map as GoogleMap, AdvancedMarker, Pin } from '@vis.gl/react-google-maps';
import { CompatibilityResult, ConnectionRecord, FlatListing } from '../types';
import { PropertyVisual } from './PropertyVisual';
import { NeighborhoodGrounding } from './NeighborhoodGrounding';

interface ListingDetailModalProps {
  listing: FlatListing;
  compatibility: CompatibilityResult;
  connection?: ConnectionRecord;
  mapsApiKey: string;
  onClose: () => void;
  onConnect: (listing: FlatListing, introNote: string) => void;
  onOpenChat: (listing: FlatListing) => void;
  onStartMaskedCall: (listing: FlatListing) => void;
  onReportListing: (listing: FlatListing) => void;
}

export const ListingDetailModal: React.FC<ListingDetailModalProps> = ({
  listing,
  compatibility,
  connection,
  mapsApiKey,
  onClose,
  onConnect,
  onOpenChat,
  onStartMaskedCall,
  onReportListing,
}) => {
  const [introNote, setIntroNote] = useState(
    `Hi ${listing.roommates[0]?.name.split(' ')[0] || 'there'}, I loved your flat in ${listing.location} and our routines match really well!`
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white w-full max-w-4xl rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Top Modal Bar */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-medium text-violet-700 truncate">
              {listing.state} · {listing.city} · {listing.location} · {listing.bhk}
            </p>
            <h2
              id="detail-modal-title"
              className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate"
            >
              {listing.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close property details"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
          {/* Hero Visual + Financial Summary */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-stretch">
            <div className="md:col-span-7 rounded-2xl overflow-hidden aspect-[4/3] border border-slate-200">
              <PropertyVisual listing={listing} className="w-full h-full" />
            </div>

            <div className="md:col-span-5 flex flex-col justify-between bg-slate-50 border border-slate-200 rounded-2xl p-5">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <span className="text-xs font-medium text-slate-500">Monthly Rent</span>
                    <p className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                      ₹{listing.rent.toLocaleString('en-IN')}
                      <span className="text-sm font-sans font-normal text-slate-500">/mo</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-medium text-slate-500">Security Deposit</span>
                    <p className="font-mono text-base font-semibold tabular-nums text-slate-800">
                      ₹{listing.deposit.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <dl className="mt-4 pt-4 border-t border-slate-200 space-y-2.5 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Furnishing</dt>
                    <dd className="font-semibold text-slate-900">{listing.furnishing}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Available Rooms</dt>
                    <dd className="font-semibold font-mono tabular-nums text-slate-900">
                      {listing.availableRooms} of {listing.totalRooms}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Move-in</dt>
                    <dd className="font-semibold text-slate-900">{listing.moveInDate}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-500">Preference</dt>
                    <dd className="font-semibold text-slate-900">{listing.preferredGender}</dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-200 flex items-start gap-2 text-xs text-slate-600">
                <MapPin className="w-4 h-4 text-blue-900 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{listing.landmark}</span>
              </div>
            </div>
          </div>

          {/* Description & Amenities */}
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">About the Flat</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">{listing.description}</p>
            <p className="mt-3 text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Amenities: </span>
              {listing.amenities.join(' · ')}
            </p>
          </div>

          {/* Compatibility Match Breakdown */}
          <div className="bg-violet-50/60 border border-violet-200/80 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Compatibility Analysis
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {compatibility.reasons.join(' · ')}
                </p>
              </div>
              <div className="text-right">
                <span className="font-mono text-2xl font-bold tabular-nums text-violet-700">
                  {compatibility.score}%
                </span>
                <p className="text-xs font-semibold text-blue-900">
                  {compatibility.summaryLabel}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {compatibility.breakdown.map((item) => {
                const pct = Math.round((item.score / item.maxScore) * 100);
                return (
                  <div key={item.factor} className="bg-white rounded-xl p-3 border border-violet-100">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                      <span>{item.factor}</span>
                      <span className="font-mono tabular-nums text-violet-700">
                        {item.score}/{item.maxScore}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-violet-700 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">{item.note}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Location Map & Google Maps Grounding */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900">
                Neighborhood Map & Nearby Essentials
              </h3>
              <span className="text-xs text-slate-500">
                {listing.location}, {listing.city}, {listing.state}
              </span>
            </div>

            {mapsApiKey && (
              <div className="w-full h-[220px] rounded-2xl overflow-hidden border border-slate-200">
                <GoogleMap
                  mapId="DEMO_MAP_ID"
                  defaultCenter={{ lat: listing.lat, lng: listing.lng }}
                  defaultZoom={14}
                  gestureHandling="cooperative"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  className="w-full h-full"
                >
                  <AdvancedMarker
                    position={{ lat: listing.lat, lng: listing.lng }}
                    title={listing.title}
                  >
                    <Pin
                      background="#6d28d9"
                      borderColor="#4c1d95"
                      glyphColor="#ffffff"
                    />
                  </AdvancedMarker>
                </GoogleMap>
              </div>
            )}

            <NeighborhoodGrounding listing={listing} />
          </div>

          {/* Roommate Profiles */}
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 mb-3">
              Current Roommates ({listing.roommates.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {listing.roommates.map((rm) => (
                <div
                  key={rm.id}
                  className="border border-slate-200 rounded-2xl p-4 bg-white flex flex-col justify-between"
                >
                  <div>
                    <div>
                      <h4 className="font-display font-bold text-slate-900">
                        {rm.name}, {rm.age}
                      </h4>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {rm.role} · {rm.organization}
                      </p>
                    </div>

                    <p className="mt-3 text-xs text-slate-600 leading-relaxed">{rm.bio}</p>

                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                      <p>
                        <span className="font-semibold text-slate-800">Routine: </span>
                        {rm.workRoutine} · {rm.sleepingHabit}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-800">Food & Lifestyle: </span>
                        {rm.foodPreference} · {rm.lifestyleTags.join(', ')}
                      </p>
                      <p>
                        <span className="font-semibold text-slate-800">Languages: </span>
                        {rm.languages.join(', ')} · {rm.responseTime}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Request to Connect Box */}
          <div className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-slate-50">
            {connection ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-sm text-emerald-800 font-medium">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" aria-hidden="true" />
                  <span>
                    Connection request sent! You can now message directly or place a privacy-masked call.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenChat(listing)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" aria-hidden="true" />
                  <span>Open Chat</span>
                </button>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="connect-intro-note"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Introductory Note to {listing.roommates[0]?.name}
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="connect-intro-note"
                    type="text"
                    value={introNote}
                    onChange={(e) => setIntroNote(e.target.value)}
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-violet-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => onConnect(listing, introNote)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" aria-hidden="true" />
                    <span>Request to Connect</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onReportListing(listing)}
            className="min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Flag className="w-4 h-4" aria-hidden="true" />
            <span>Report or Block</span>
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onStartMaskedCall(listing)}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-blue-900 text-blue-900 hover:bg-blue-50 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <PhoneCall className="w-4 h-4" aria-hidden="true" />
              <span>Masked Call</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenChat(listing)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" aria-hidden="true" />
              <span>Message</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
