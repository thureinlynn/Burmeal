import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import { Shop } from '../types';
import {
  buildOsmNominatimSearchUrl,
  buildShopLocationLinks,
  Coordinates,
  getDefaultCenterForCountry,
  parseOsmNominatimResult,
} from '../utils/shopLocationHelpers';

interface ShopLocationModalProps {
  shop: Shop;
  isOpen: boolean;
  onClose: () => void;
}

function createPinMarkerIcon() {
  return L.divIcon({
    className: 'burmeal-osm-pin',
    html: `
      <div style="position:relative;width:30px;height:38px;display:flex;align-items:center;justify-content:center;">
        <svg viewBox="0 0 24 30" width="30" height="38" style="filter:drop-shadow(0 3px 6px rgba(0,0,0,0.35));overflow:visible;">
          <path d="M12 0C5.37 0 0 5.37 0 12c0 8.5 12 18 12 18s12-9.5 12-18C24 5.37 18.63 0 12 0z" fill="#d97706" stroke="#ffffff" stroke-width="2"/>
          <circle cx="12" cy="11.5" r="4.2" fill="#ffffff"/>
        </svg>
      </div>
    `,
    iconSize: [30, 38],
    iconAnchor: [15, 38],
    popupAnchor: [0, -34],
  });
}

export const ShopLocationModal: React.FC<ShopLocationModalProps> = ({
  shop,
  isOpen,
  onClose,
}) => {
  const links = useMemo(() => buildShopLocationLinks(shop), [shop]);
  const fallbackCenter = useMemo(
    () => getDefaultCenterForCountry(shop.country, shop.city),
    [shop.country, shop.city]
  );

  const [resolvedCenter, setResolvedCenter] = useState<Coordinates>(
    () => links.coordinates || fallbackCenter
  );
  const [hasExactPin, setHasExactPin] = useState<boolean>(links.hasCoordinates);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [copiedText, setCopiedText] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Resolve coordinates: use saved lat/lng directly, or geocode the shop's input address
  useEffect(() => {
    if (!isOpen) return;
    if (links.coordinates) {
      setResolvedCenter(links.coordinates);
      setHasExactPin(true);
      setStatusMessage('');
      return;
    }

    setResolvedCenter(fallbackCenter);
    setHasExactPin(false);

    const addressQuery = [shop.address, shop.locationArea, shop.city, shop.region]
      .map((p) => (typeof p === 'string' ? p.trim() : ''))
      .filter(Boolean)
      .join(', ');

    const searchUrl = buildOsmNominatimSearchUrl(addressQuery || shop.city || '', shop.country);
    if (!searchUrl) {
      setStatusMessage('Showing regional map area for this kitchen.');
      return;
    }

    let cancelled = false;
    setStatusMessage('Locating address on map...');
    fetch(searchUrl, { headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        const match = parseOsmNominatimResult(data);
        if (match) {
          setResolvedCenter({ lat: match.lat, lng: match.lng });
          setHasExactPin(true);
          setStatusMessage('');
        } else {
          setStatusMessage('Showing city area — open in your preferred map app for exact street lookup.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatusMessage('Showing city area — open in your preferred map app for exact street lookup.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    links.coordinates,
    fallbackCenter,
    shop.address,
    shop.locationArea,
    shop.city,
    shop.region,
    shop.country,
  ]);

  // Initialize Leaflet map when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const initialZoom = hasExactPin ? 15 : 12;
    const map = L.map(container, {
      center: [resolvedCenter.lat, resolvedCenter.lng],
      zoom: initialZoom,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([resolvedCenter.lat, resolvedCenter.lng], {
      icon: createPinMarkerIcon(),
      title: shop.name,
    }).addTo(map);

    mapRef.current = map;
    markerRef.current = marker;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      markerRef.current?.remove();
      markerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [isOpen]);

  // Update map center/marker when resolvedCenter updates
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!isOpen || !map || !marker) return;

    marker.setLatLng([resolvedCenter.lat, resolvedCenter.lng]);
    map.setView([resolvedCenter.lat, resolvedCenter.lng], hasExactPin ? 15 : 12, {
      animate: true,
    });
  }, [isOpen, resolvedCenter, hasExactPin]);

  if (!isOpen || typeof document === 'undefined') return null;

  const copyPayload = links.coordinates
    ? links.formattedAddress
      ? `${links.formattedAddress} (${links.coordinates.lat.toFixed(5)}, ${links.coordinates.lng.toFixed(5)})`
      : `${links.coordinates.lat.toFixed(6)}, ${links.coordinates.lng.toFixed(6)}`
    : links.queryLabel;

  const handleCopyLocation = async () => {
    if (!copyPayload) return;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(copyPayload);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = copyPayload;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2000);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-xs animate-modal-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="shop-location-modal-title"
      data-testid="shop-location-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-white dark:bg-stone-900 rounded-2xl border border-stone-200 dark:border-stone-800 shadow-2xl overflow-hidden animate-modal-card-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3
                id="shop-location-modal-title"
                className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate"
              >
                {shop.name} — Location
              </h3>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                {links.formattedAddress || links.queryLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location map"
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Interactive Map Preview */}
          <div
            ref={mapContainerRef}
            data-testid="shop-location-map"
            className="w-full h-48 sm:h-60 rounded-xl overflow-hidden border border-stone-200 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 relative z-0 shrink-0"
          />

          {statusMessage && (
            <p className="text-[11px] text-stone-500 dark:text-stone-400">{statusMessage}</p>
          )}

          {/* Address & Coordinates Details + Copy */}
          <div className="p-3 rounded-xl bg-stone-50 dark:bg-stone-800/70 border border-stone-200/80 dark:border-stone-700/80 flex items-start justify-between gap-2.5">
            <div className="min-w-0 space-y-0.5 text-xs">
              <p className="font-semibold text-stone-900 dark:text-stone-100 break-words">
                {links.formattedAddress || shop.name}
              </p>
              {links.coordinates && (
                <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                  {links.coordinates.lat.toFixed(5)}, {links.coordinates.lng.toFixed(5)}
                </p>
              )}
            </div>
            {copyPayload && (
              <button
                type="button"
                onClick={handleCopyLocation}
                data-testid="copy-shop-location-btn"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-600 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:border-amber-500 transition-colors shrink-0 cursor-pointer"
              >
                {copiedText ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Open in Preferred Map App */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Open in Map App
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {links.googleMapsUrl && (
                <a
                  href={links.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-google-maps-link"
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:border-amber-400 text-xs font-bold text-stone-800 dark:text-stone-100 transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>Google Maps</span>
                  <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                </a>
              )}

              {links.appleMapsUrl && (
                <a
                  href={links.appleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-apple-maps-link"
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:border-amber-400 text-xs font-bold text-stone-800 dark:text-stone-100 transition-colors"
                >
                  <Navigation className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>Apple Maps</span>
                  <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                </a>
              )}

              {links.openStreetMapUrl && (
                <a
                  href={links.openStreetMapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="open-osm-link"
                  className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 hover:border-amber-400 text-xs font-bold text-stone-800 dark:text-stone-100 transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>OpenStreetMap</span>
                  <ExternalLink className="w-3 h-3 opacity-60 shrink-0" />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
