import React from 'react';
import { SlidersHorizontal, RotateCcw, Bookmark } from 'lucide-react';
import { FilterState, FurnishingType } from '../types';
import {
  getCitiesForState,
  getCityAndStateForLocality,
  getLocalitiesForCity,
  getStateForCity,
  SUPPORTED_STATES,
  SupportedCity,
  SupportedState,
} from '../data/locations';

interface FilterBarProps {
  filters: FilterState;
  totalResults: number;
  savedCount: number;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  filters,
  totalResults,
  savedCount,
  onChangeFilters,
  onResetFilters,
}) => {
  const update = <K extends keyof FilterState>(key: K, value: FilterState[K]) => {
    onChangeFilters({ ...filters, [key]: value });
  };

  const availableCities = getCitiesForState(filters.state);
  const availableLocalities = getLocalitiesForCity(
    filters.city === 'All' ? null : filters.city,
    filters.state
  );

  const handleStateChange = (nextState: SupportedState | 'All') => {
    const validCities = getCitiesForState(nextState);
    const keepCity =
      filters.city !== 'All' && validCities.includes(filters.city) ? filters.city : 'All';
    const validLocalities = getLocalitiesForCity(
      keepCity === 'All' ? null : keepCity,
      nextState
    );
    const keepLoc =
      filters.location !== 'All' && validLocalities.includes(filters.location)
        ? filters.location
        : 'All';

    onChangeFilters({
      ...filters,
      state: nextState,
      city: keepCity,
      location: keepLoc,
    });
  };

  const handleCityChange = (nextCity: SupportedCity | 'All') => {
    const nextState =
      nextCity !== 'All' ? getStateForCity(nextCity) || filters.state : filters.state;
    const validLocalities = getLocalitiesForCity(
      nextCity === 'All' ? null : nextCity,
      nextState
    );
    const keepLoc =
      filters.location !== 'All' && validLocalities.includes(filters.location)
        ? filters.location
        : 'All';

    onChangeFilters({
      ...filters,
      state: nextState,
      city: nextCity,
      location: keepLoc,
    });
  };

  const handleLocalityChange = (nextLocality: string) => {
    if (nextLocality === 'All') {
      onChangeFilters({ ...filters, location: 'All' });
      return;
    }
    const info = getCityAndStateForLocality(nextLocality);
    onChangeFilters({
      ...filters,
      state: info?.state || filters.state,
      city: info?.city || filters.city,
      location: info?.locality || nextLocality,
    });
  };

  return (
    <section
      aria-label="Property Filters"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-violet-700" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-slate-900">
            Filter Flats & Roommates (Andhra Pradesh & Telangana)
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            · {totalResults} {totalResults === 1 ? 'listing' : 'listings'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => update('onlySaved', !filters.onlySaved)}
            aria-pressed={filters.onlySaved}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
              filters.onlySaved
                ? 'bg-violet-700 border-violet-700 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:border-violet-300'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Saved ({savedCount})</span>
          </button>

          <button
            type="button"
            onClick={onResetFilters}
            className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:text-violet-700 hover:bg-violet-50 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset All</span>
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* State */}
        <div>
          <label
            htmlFor="filter-state"
            className="block text-xs font-medium text-slate-600 mb-1.5"
          >
            State
          </label>
          <select
            id="filter-state"
            value={filters.state}
            onChange={(e) => handleStateChange(e.target.value as SupportedState | 'All')}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
          >
            <option value="All">All States (AP & TS)</option>
            {SUPPORTED_STATES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {/* City */}
        <div>
          <label
            htmlFor="filter-city"
            className="block text-xs font-medium text-slate-600 mb-1.5"
          >
            City
          </label>
          <select
            id="filter-city"
            value={filters.city}
            onChange={(e) => handleCityChange(e.target.value as SupportedCity | 'All')}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
          >
            <option value="All">
              {filters.state === 'All' ? 'All Cities' : `All ${filters.state} Cities`}
            </option>
            {availableCities.map((ct) => (
              <option key={ct} value={ct}>
                {ct}
              </option>
            ))}
          </select>
        </div>

        {/* Locality */}
        <div>
          <label
            htmlFor="filter-location"
            className="block text-xs font-medium text-slate-600 mb-1.5"
          >
            Locality
          </label>
          <select
            id="filter-location"
            value={filters.location}
            onChange={(e) => handleLocalityChange(e.target.value)}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
          >
            <option value="All">
              {filters.city !== 'All' ? `All ${filters.city} Localities` : 'All Localities'}
            </option>
            {availableLocalities.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
        </div>

        {/* Budget */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label
              htmlFor="filter-budget"
              className="text-xs font-medium text-slate-600"
            >
              Max Rent
            </label>
            <span className="text-xs font-mono font-semibold tabular-nums text-blue-900">
              ₹{filters.maxBudget.toLocaleString('en-IN')}
            </span>
          </div>
          <input
            id="filter-budget"
            type="range"
            min={5500}
            max={20000}
            step={500}
            value={filters.maxBudget}
            onChange={(e) => update('maxBudget', Number(e.target.value))}
            className="w-full accent-violet-700 h-2 bg-slate-200 rounded-lg cursor-pointer mt-2"
          />
          <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400 mt-1">
            <span>₹5.5k</span>
            <span>₹12k</span>
            <span>₹20k</span>
          </div>
        </div>

        {/* Furnishing */}
        <div>
          <label
            htmlFor="filter-furnishing"
            className="block text-xs font-medium text-slate-600 mb-1.5"
          >
            Furnishing
          </label>
          <select
            id="filter-furnishing"
            value={filters.furnishing}
            onChange={(e) =>
              update('furnishing', e.target.value as FurnishingType | 'All')
            }
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
          >
            <option value="All">All Types</option>
            <option value="Fully Furnished">Fully Furnished</option>
            <option value="Semi-Furnished">Semi-Furnished</option>
            <option value="Unfurnished">Unfurnished</option>
          </select>
        </div>

        {/* Available Rooms */}
        <div>
          <label
            htmlFor="filter-rooms"
            className="block text-xs font-medium text-slate-600 mb-1.5"
          >
            Available Rooms
          </label>
          <select
            id="filter-rooms"
            value={filters.minAvailableRooms}
            onChange={(e) => update('minAvailableRooms', Number(e.target.value))}
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
          >
            <option value={1}>1+ Room Available</option>
            <option value={2}>2+ Rooms Available</option>
          </select>
        </div>

        {/* Sort By */}
        <div>
          <label
            htmlFor="filter-sort"
            className="block text-xs font-medium text-slate-600 mb-1.5"
          >
            Sort By
          </label>
          <select
            id="filter-sort"
            value={filters.sortBy}
            onChange={(e) =>
              update('sortBy', e.target.value as FilterState['sortBy'])
            }
            className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
          >
            <option value="compatibility">Best Compatibility</option>
            <option value="rent-asc">Rent: Low to High</option>
            <option value="rent-desc">Rent: High to Low</option>
          </select>
        </div>
      </div>
    </section>
  );
};
