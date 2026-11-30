import React, { useState } from 'react';
import { Building2 } from 'lucide-react';
import { FlatListing } from '../types';

interface PropertyVisualProps {
  listing: FlatListing;
  className?: string;
}

const ArchitecturalIllustration: React.FC<{
  variant: FlatListing['illustrationVariant'];
  title: string;
  location: string;
}> = ({ variant = 'studio-loft', title, location }) => {
  const palettes: Record<
    NonNullable<FlatListing['illustrationVariant']>,
    { bg: string; wall: string; accent: string; windowBg: string; floor: string }
  > = {
    'campus-flat': {
      bg: '#F8FAFC',
      wall: '#EDE9FE',
      accent: '#5B21B6',
      windowBg: '#DBEAFE',
      floor: '#E2E8F0',
    },
    'metro-suite': {
      bg: '#F8FAFC',
      wall: '#EFF6FF',
      accent: '#1E3A8A',
      windowBg: '#E0E7FF',
      floor: '#E2E8F0',
    },
    'terrace-2bhk': {
      bg: '#F8FAFC',
      wall: '#F3E8FF',
      accent: '#6D28D9',
      windowBg: '#DCFCE7',
      floor: '#E2E8F0',
    },
    'studio-loft': {
      bg: '#F8FAFC',
      wall: '#F1F5F9',
      accent: '#312E81',
      windowBg: '#E0F2FE',
      floor: '#E2E8F0',
    },
  };

  const p = palettes[variant];

  return (
    <div
      className="w-full h-full relative overflow-hidden flex items-center justify-center"
      style={{ backgroundColor: p.bg }}
      aria-label={`${title} in ${location}`}
    >
      <svg
        viewBox="0 0 400 300"
        className="w-full h-full object-cover"
        role="img"
        aria-label={`Architectural interior view of ${title}`}
      >
        <rect width="400" height="300" fill={p.bg} />
        <polygon points="0,220 400,220 400,300 0,300" fill={p.floor} />
        <rect x="30" y="25" width="340" height="195" rx="6" fill={p.wall} stroke="#CBD5E1" strokeWidth="1.5" />

        {/* Large balcony / daylight window */}
        <rect x="65" y="48" width="145" height="128" rx="4" fill={p.windowBg} stroke="#94A3B8" strokeWidth="2" />
        <line x1="138" y1="48" x2="138" y2="176" stroke="#94A3B8" strokeWidth="2" />
        <line x1="65" y1="112" x2="210" y2="112" stroke="#94A3B8" strokeWidth="1.5" />
        {/* Sunbeams */}
        <polygon points="65,176 210,176 260,245 45,245" fill="#FFFFFF" opacity="0.45" />

        {/* Study desk & laptop */}
        <rect x="235" y="152" width="110" height="10" rx="2" fill={p.accent} />
        <rect x="245" y="162" width="8" height="58" fill="#475569" />
        <rect x="327" y="162" width="8" height="58" fill="#475569" />
        <polygon points="270,152 308,152 315,126 277,126" fill="#1E293B" />

        {/* Sofa / Bed silhouette */}
        <rect x="55" y="185" width="150" height="44" rx="8" fill="#FFFFFF" stroke={p.accent} strokeWidth="2" />
        <rect x="65" y="175" width="44" height="20" rx="5" fill={p.accent} opacity="0.85" />
        <rect x="115" y="175" width="44" height="20" rx="5" fill="#1E3A8A" opacity="0.75" />

        {/* Framed art & pendant lamp */}
        <rect x="255" y="62" width="70" height="52" rx="3" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.5" />
        <circle cx="290" cy="88" r="14" fill={p.accent} opacity="0.2" />
        <line x1="175" y1="25" x2="175" y2="60" stroke="#475569" strokeWidth="1.5" />
        <path d="M158 60 Q175 48 192 60 Z" fill={p.accent} />

        {/* Indoor plant */}
        <rect x="28" y="188" width="20" height="28" rx="3" fill="#7C3AED" opacity="0.85" />
        <circle cx="38" cy="176" r="13" fill="#10B981" opacity="0.75" />
        <circle cx="30" cy="166" r="9" fill="#059669" opacity="0.8" />
      </svg>
    </div>
  );
};

export const PropertyVisual: React.FC<PropertyVisualProps> = ({ listing, className = '' }) => {
  const [imgError, setImgError] = useState(false);

  if (listing.imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={listing.imageUrl}
          alt={`${listing.title} in ${listing.location}`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  if (listing.illustrationVariant) {
    return (
      <div className={`relative overflow-hidden bg-slate-50 ${className}`}>
        <ArchitecturalIllustration
          variant={listing.illustrationVariant}
          title={listing.title}
          location={listing.location}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-violet-50 via-slate-50 to-blue-50 flex flex-col items-center justify-center p-4 text-center ${className}`}
    >
      <Building2 className="w-8 h-8 text-violet-700 mb-2" aria-hidden="true" />
      <p className="text-xs font-medium text-slate-700 line-clamp-1">{listing.location}</p>
    </div>
  );
};
