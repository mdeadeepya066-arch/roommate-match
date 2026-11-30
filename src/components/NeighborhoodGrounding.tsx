import React, { useState } from 'react';
import {
  Compass,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { FlatListing, MapsGroundingResponse } from '../types';

interface NeighborhoodGroundingProps {
  listing: FlatListing;
}

const QUICK_TOPICS = [
  {
    label: 'Metro & Transit',
    prompt: 'What are the nearest metro stations, bus stops, and commute options?',
  },
  {
    label: 'Tech Parks & Colleges',
    prompt: 'Which major IT parks, offices, or universities are closest?',
  },
  {
    label: 'Veg Dining & Groceries',
    prompt: 'What vegetarian restaurants, supermarkets, and daily essentials are nearby?',
  },
  {
    label: 'Hospitals & Gyms',
    prompt: 'What hospitals, pharmacies, and fitness centers are within 2-3 km?',
  },
];

function renderFormattedLines(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      return <div key={idx} className="h-2" />;
    }

    const isBullet = line.startsWith('- ') || line.startsWith('* ') || /^\d+\.\s/.test(line);
    const cleaned = line.replace(/^[-*]\s+/, '').replace(/^#{1,3}\s+/, '');

    // Render **bold** segments safely without raw HTML injection
    const parts = cleaned.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={pIdx} className="font-semibold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={pIdx}>{part}</React.Fragment>;
    });

    if (line.startsWith('#')) {
      return (
        <p key={idx} className="font-display font-bold text-slate-900 text-xs sm:text-sm mt-2">
          {parts}
        </p>
      );
    }

    if (isBullet) {
      return (
        <li key={idx} className="ml-4 list-disc text-xs sm:text-sm text-slate-700 leading-relaxed">
          {parts}
        </li>
      );
    }

    return (
      <p key={idx} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
        {parts}
      </p>
    );
  });
}

export const NeighborhoodGrounding: React.FC<NeighborhoodGroundingProps> = ({ listing }) => {
  const [customQuery, setCustomQuery] = useState('');
  const [activePrompt, setActivePrompt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MapsGroundingResponse | null>(null);
  const [useCurrentLocation, setUseCurrentLocation] = useState(false);

  const runGroundingQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;

    setLoading(true);
    setError(null);
    setActivePrompt(trimmed);

    let latitude = listing.lat;
    let longitude = listing.lng;
    let locationLabel = `${listing.landmark}, ${listing.location}, ${listing.city}, India`;

    if (useCurrentLocation && typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
        });
        latitude = pos.coords.latitude;
        longitude = pos.coords.longitude;
        locationLabel = `${listing.location}, ${listing.city} (and user's current coordinates)`;
      } catch {
        // Fall back gracefully to listing coordinates if geolocation is declined/unavailable
      }
    }

    try {
      const response = await fetch('/api/maps-grounding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          latitude,
          longitude,
          locationLabel,
        }),
      });

      const data = (await response.json()) as MapsGroundingResponse & { error?: string };
      if (!response.ok) {
        if (
          response.status === 429 ||
          data.error?.includes('RESOURCE_EXHAUSTED')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        throw new Error(data.error || 'Unable to fetch neighborhood insights right now.');
      }

      setResult({
        answer: data.answer || '',
        places: Array.isArray(data.places) ? data.places : [],
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load neighborhood data. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runGroundingQuery(customQuery);
  };

  return (
    <div className="border border-slate-200 rounded-2xl p-4 sm:p-5 bg-white space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-violet-700 shrink-0" aria-hidden="true" />
          <div>
            <h4 className="font-display text-sm sm:text-base font-bold text-slate-900">
              Neighborhood Explorer (Google Maps Grounded)
            </h4>
            <p className="text-xs text-slate-500">
              Ask about real transit, offices, cafes, or essentials near {listing.location}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setUseCurrentLocation((v) => !v)}
          aria-pressed={useCurrentLocation}
          className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1 transition-colors cursor-pointer ${
            useCurrentLocation
              ? 'bg-blue-900 border-blue-900 text-white'
              : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-violet-300'
          }`}
        >
          <Navigation className="w-3 h-3" aria-hidden="true" />
          <span>{useCurrentLocation ? 'Using My GPS' : 'Use Flat Location'}</span>
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-2">
        {QUICK_TOPICS.map((topic) => (
          <button
            key={topic.label}
            type="button"
            disabled={loading}
            onClick={() => {
              setCustomQuery(topic.prompt);
              void runGroundingQuery(topic.prompt);
            }}
            className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
              activePrompt === topic.prompt
                ? 'bg-violet-700 border-violet-700 text-white'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-violet-300 hover:text-violet-800'
            }`}
          >
            {topic.label}
          </button>
        ))}
      </div>

      {/* Custom Search Input */}
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          value={customQuery}
          onChange={(e) => setCustomQuery(e.target.value)}
          placeholder={`Ask about places near ${listing.location} (e.g., nearest metro or co-working space)...`}
          aria-label="Ask about nearby places on Google Maps"
          className="flex-1 min-h-[40px] rounded-xl border border-slate-300 bg-slate-50 focus:bg-white px-3.5 text-xs sm:text-sm text-slate-900 focus:border-violet-700 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !customQuery.trim()}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Search className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{loading ? 'Searching Maps…' : 'Explore Nearby'}</span>
        </button>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="rounded-xl border border-violet-200/80 bg-violet-50/40 p-4 space-y-4">
          {result.answer && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-800">
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Maps-Grounded Summary</span>
              </div>
              <div className="space-y-1">{renderFormattedLines(result.answer)}</div>
            </div>
          )}

          {result.places.length > 0 && (
            <div className="pt-3 border-t border-violet-200/70 space-y-2.5">
              <p className="text-xs font-bold text-slate-900">
                Referenced Places on Google Maps ({result.places.length})
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {result.places.map((place, idx) => (
                  <li
                    key={`${place.uri}-${idx}`}
                    className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-1.5 min-w-0">
                        <MapPin
                          className="w-3.5 h-3.5 text-violet-700 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <a
                          href={place.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-blue-900 hover:text-violet-700 underline decoration-slate-300 underline-offset-2 break-words"
                        >
                          {place.title}
                        </a>
                      </div>
                      <a
                        href={place.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Open ${place.title} in Google Maps`}
                        className="text-slate-400 hover:text-violet-700 shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>

                    {place.reviewSnippets && place.reviewSnippets.length > 0 && (
                      <div className="text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2 space-y-1">
                        {place.reviewSnippets.slice(0, 2).map((snip, sIdx) => (
                          <p key={sIdx} className="line-clamp-2 italic">
                            “{snip.text}”
                            {snip.uri && (
                              <>
                                {' '}
                                <a
                                  href={snip.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="not-italic font-semibold text-violet-700 underline"
                                >
                                  Review
                                </a>
                              </>
                            )}
                          </p>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
