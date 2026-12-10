import { geoBounds } from 'd3-geo';
import type { Feature, GeoJsonProperties, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import worldAtlasCountries from 'world-atlas/countries-110m.json';
import { resolveFeatureAlpha2 } from './map-hud.utils';

export interface CountryGeoFeature extends Feature<Geometry, GeoJsonProperties> {
  alpha2: string | null;
  displayName: string;
  /** Precomputed [[minLng, minLat], [maxLng, maxLat]] for O(1) hover bbox pruning */
  geoBbox: [[number, number], [number, number]];
}

let cachedFeatures: CountryGeoFeature[] | null = null;

export function getWorldAtlasCountryFeatures(): CountryGeoFeature[] {
  if (cachedFeatures) return cachedFeatures;

  const topology = worldAtlasCountries as unknown as Topology<{
    countries: GeometryCollection<{ name?: string }>;
  }>;
  const collection = feature(topology, topology.objects.countries);

  cachedFeatures = collection.features.map((f) => {
    const props = (f.properties ?? {}) as { name?: string };
    const name = props.name || 'Unknown';
    const alpha2 = resolveFeatureAlpha2(f.id, name);
    const geoBbox = geoBounds(f);
    return {
      ...f,
      alpha2,
      displayName: name,
      geoBbox,
    };
  });

  return cachedFeatures;
}

export function isLngLatInsideBbox(
  lng: number,
  lat: number,
  bbox: [[number, number], [number, number]]
): boolean {
  const [[minLng, minLat], [maxLng, maxLat]] = bbox;
  if (lat < minLat - 1 || lat > maxLat + 1) return false;
  // Handle antimeridian-crossing features cleanly (e.g., Fiji / Russia)
  if (minLng > maxLng) {
    return lng >= minLng - 1 || lng <= maxLng + 1;
  }
  return lng >= minLng - 1 && lng <= maxLng + 1;
}
