export interface ReverseGeoResult {
  street: string;
  area: string;
  city: string;
  state: string;
  country: string;
  postcode: string;
  formatted: string;
  displayName: string;
}

export interface StreetSearchResult {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  type: string;
}

export async function reverseGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal
): Promise<ReverseGeoResult> {
  try {
    const url = new URL('/api/reverse-geocode', window.location.origin);
    url.searchParams.set('lat', latitude.toFixed(6));
    url.searchParams.set('lng', longitude.toFixed(6));

    const res = await fetch(url.toString(), { signal });
    if (res.ok) {
      const data = (await res.json()) as Partial<ReverseGeoResult>;
      const fallback = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      return {
        street: data.street || fallback,
        area: data.area || '',
        city: data.city || '',
        state: data.state || '',
        country: data.country || '',
        postcode: data.postcode || '',
        formatted: data.formatted || fallback,
        displayName: data.displayName || data.formatted || fallback,
      };
    }
  } catch {
    // Graceful fallback to coordinates
  }

  const fallback = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  return {
    street: fallback,
    area: '',
    city: '',
    state: '',
    country: '',
    postcode: '',
    formatted: fallback,
    displayName: fallback,
  };
}

export async function searchStreets(
  query: string,
  signal?: AbortSignal
): Promise<StreetSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = new URL('/api/search-streets', window.location.origin);
  url.searchParams.set('q', trimmed);

  const res = await fetch(url.toString(), { signal });
  if (!res.ok) {
    throw new Error('Could not search streets right now.');
  }
  const data = (await res.json()) as { results?: StreetSearchResult[] };
  return Array.isArray(data.results) ? data.results : [];
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}
