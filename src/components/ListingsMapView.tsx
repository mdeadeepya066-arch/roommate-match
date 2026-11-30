import React, { useEffect, useMemo, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { MapPin, ArrowRight } from 'lucide-react';
import { CompatibilityResult, FlatListing } from '../types';
import { CITY_COORDINATES, SupportedState } from '../data/locations';

interface ScoredListingItem {
  listing: FlatListing;
  compatibility: CompatibilityResult;
}

interface ListingsMapViewProps {
  items: ScoredListingItem[];
  mapsApiKey: string;
  onSelectListing: (listing: FlatListing) => void;
}

type StateFocus = 'All' | SupportedState;

const STATE_CENTERS: Record<SupportedState, { center: google.maps.LatLngLiteral; zoom: number }> = {
  Telangana: { center: { lat: 17.55, lng: 78.75 }, zoom: 8 },
  'Andhra Pradesh': { center: { lat: 16.55, lng: 81.1 }, zoom: 7 },
};

interface FlatMarkerProps {
  item: ScoredListingItem;
  isSelected: boolean;
  onMarkerClick: (
    listingId: string,
    marker: google.maps.marker.AdvancedMarkerElement
  ) => void;
}

const FlatAdvancedMarker: React.FC<FlatMarkerProps> = ({
  item,
  isSelected,
  onMarkerClick,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const { listing, compatibility } = item;

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: listing.lat, lng: listing.lng }}
      zIndex={isSelected ? 1000 : compatibility.score}
      title={`${listing.title} - ₹${listing.rent.toLocaleString('en-IN')}/mo`}
      onClick={() => {
        if (marker) {
          onMarkerClick(listing.id, marker);
        }
      }}
    >
      <div
        className={`px-2.5 py-1 rounded-xl font-mono text-xs font-bold tabular-nums shadow-md border transition-transform ${
          isSelected
            ? 'bg-blue-900 text-white border-white scale-110'
            : 'bg-violet-700 text-white border-violet-200 hover:scale-105'
        }`}
      >
        ₹{(listing.rent / 1000).toFixed(1).replace(/\.0$/, '')}k
      </div>
    </AdvancedMarker>
  );
};

interface MapViewportControllerProps {
  stateFocus: StateFocus;
  items: ScoredListingItem[];
}

const MapViewportController: React.FC<MapViewportControllerProps> = ({
  stateFocus,
  items,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;

    const targetItems =
      stateFocus === 'All'
        ? items
        : items.filter((i) => i.listing.state === stateFocus);

    if (targetItems.length === 1) {
      map.panTo({ lat: targetItems[0].listing.lat, lng: targetItems[0].listing.lng });
      map.setZoom(13);
      return;
    }

    if (targetItems.length > 1) {
      const uniqueCities = new Set(targetItems.map((i) => i.listing.city));
      if (uniqueCities.size === 1) {
        const onlyCity = Array.from(uniqueCities)[0];
        const cityMeta = CITY_COORDINATES[onlyCity];
        map.panTo({ lat: cityMeta.lat, lng: cityMeta.lng });
        map.setZoom(cityMeta.zoom);
        return;
      }
      const bounds = new google.maps.LatLngBounds();
      for (const item of targetItems) {
        bounds.extend({ lat: item.listing.lat, lng: item.listing.lng });
      }
      map.fitBounds(bounds, 52);
      return;
    }

    if (stateFocus === 'Andhra Pradesh' || stateFocus === 'Telangana') {
      const target = STATE_CENTERS[stateFocus];
      map.panTo(target.center);
      map.setZoom(target.zoom);
    }
  }, [map, stateFocus, items]);

  return null;
};

export const ListingsMapView: React.FC<ListingsMapViewProps> = ({
  items,
  mapsApiKey,
  onSelectListing,
}) => {
  const [stateFocus, setStateFocus] = useState<StateFocus>('All');
  const [selectedId, setSelectedId] = useState<string | null>(items[0]?.listing.id || null);
  const [selectedMarker, setSelectedMarker] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);

  const selectedItem = useMemo(
    () => items.find((i) => i.listing.id === selectedId) || null,
    [items, selectedId]
  );

  const defaultCenter = useMemo(() => {
    if (items.length > 0) {
      return { lat: items[0].listing.lat, lng: items[0].listing.lng };
    }
    return CITY_COORDINATES.Hyderabad;
  }, [items]);

  if (!mapsApiKey) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center">
        <MapPin className="w-8 h-8 text-violet-700 mx-auto mb-2" aria-hidden="true" />
        <h3 className="font-display text-base font-bold text-slate-900">
          Interactive Map Unavailable
        </h3>
        <p className="mt-1 text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
          Google Maps API key is not loaded in this session. Switch back to Grid View to browse all
          filtered flats.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
      {/* State Focus Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <MapPin className="w-4 h-4 text-violet-700 shrink-0" aria-hidden="true" />
          <span>Click any rent pin to preview compatibility and open flat details</span>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {(['All', 'Telangana', 'Andhra Pradesh'] as const).map((region) => (
            <button
              key={region}
              type="button"
              onClick={() => setStateFocus(region)}
              className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                stateFocus === region
                  ? 'bg-white text-violet-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {region === 'All' ? 'All (AP & TS)' : region}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full h-[460px] sm:h-[520px] relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={defaultCenter}
          defaultZoom={7}
          gestureHandling="greedy"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          className="w-full h-full"
        >
          <MapViewportController stateFocus={stateFocus} items={items} />

          {items.map((item) => (
            <FlatAdvancedMarker
              key={item.listing.id}
              item={item}
              isSelected={selectedId === item.listing.id}
              onMarkerClick={(id, marker) => {
                setSelectedId(id);
                setSelectedMarker(marker);
              }}
            />
          ))}

          {selectedItem && selectedMarker && (
            <InfoWindow
              anchor={selectedMarker}
              maxWidth={270}
              onCloseClick={() => {
                setSelectedId(null);
                setSelectedMarker(null);
              }}
            >
              <div className="p-1 space-y-2 text-slate-900">
                <div>
                  <p className="text-[11px] font-semibold text-violet-700">
                    {selectedItem.listing.location}, {selectedItem.listing.city} · {selectedItem.listing.bhk}
                  </p>
                  <h4 className="font-display font-bold text-sm leading-snug">
                    {selectedItem.listing.title}
                  </h4>
                </div>
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-bold text-slate-900">
                    ₹{selectedItem.listing.rent.toLocaleString('en-IN')}/mo
                  </span>
                  <span className="font-bold text-violet-700">
                    {selectedItem.compatibility.score}% Match
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  {selectedItem.listing.roommates[0]?.name} ·{' '}
                  {selectedItem.listing.roommates[0]?.foodPreference}
                </p>
                <button
                  type="button"
                  onClick={() => onSelectListing(selectedItem.listing)}
                  className="w-full min-h-[34px] px-3 py-1.5 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>View Flat Details</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>
      </div>
    </div>
  );
};
