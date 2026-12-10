import type {
  MapFlowCategory,
  MapGeoCountryStats,
  MapGeoFlow,
} from '../types/dashboard.types';

export type MapHudLayerFilter = 'all' | 'threats' | 'api' | 'access';

export interface FlowCategoryVisual {
  category: MapFlowCategory;
  label: string;
  shortLabel: string;
  meaning: string;
  color: string;
}

export const MAP_FLOW_VISUALS: Record<MapFlowCategory, FlowCategoryVisual> = {
  access: {
    category: 'access',
    label: 'Access',
    shortLabel: 'Access',
    meaning: 'Login and session traffic',
    color: '#38BDF8',
  },
  api: {
    category: 'api',
    label: 'API',
    shortLabel: 'API',
    meaning: 'Authenticated API traffic',
    color: '#34D399',
  },
  blocked: {
    category: 'blocked',
    label: 'Blocked',
    shortLabel: 'Blocked',
    meaning: 'Attack blocked at edge',
    color: '#EF4444',
  },
  challenged: {
    category: 'challenged',
    label: 'Challenged',
    shortLabel: 'Challenge',
    meaning: 'Managed challenge or rate limit',
    color: '#F59E0B',
  },
  suspicious: {
    category: 'suspicious',
    label: 'Suspicious',
    shortLabel: 'Trapped',
    meaning: 'Suspicious or trapped traffic (e.g. Link Maze)',
    color: '#E879F9',
  },
};

export const MAP_POP_COLORS = {
  normalRing: '#9CA3AF', // Neutral gray ring
  busyRing: '#FBBF24', // Amber ring for busy POP
  viewerAccent: '#22D3EE', // HUD cyan accent for user's POP radar
} as const;

export function filterFlowsByLayer(
  flows: MapGeoFlow[],
  layer: MapHudLayerFilter
): MapGeoFlow[] {
  if (layer === 'all') return flows;
  if (layer === 'threats') {
    return flows.filter(
      (f) =>
        f.category === 'blocked' ||
        f.category === 'challenged' ||
        f.category === 'suspicious'
    );
  }
  if (layer === 'api') return flows.filter((f) => f.category === 'api');
  return flows.filter((f) => f.category === 'access');
}

export function countryCodeToFlag(code?: string): string {
  const c = (code || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c) || c === 'XX') return '';
  return String.fromCodePoint(c.charCodeAt(0) + 127397, c.charCodeAt(1) + 127397);
}

/**
 * ISO 3166-1 numeric ID -> Alpha-2 lookup matching all 177 features in world-atlas/countries-110m.json.
 */
export const NUMERIC_TO_ALPHA2: Record<string, string> = {
  '004': 'AF', '008': 'AL', '010': 'AQ', '012': 'DZ', '024': 'AO',
  '031': 'AZ', '032': 'AR', '036': 'AU', '040': 'AT', '044': 'BS',
  '050': 'BD', '051': 'AM', '056': 'BE', '064': 'BT', '068': 'BO',
  '070': 'BA', '072': 'BW', '076': 'BR', '084': 'BZ', '090': 'SB',
  '096': 'BN', '100': 'BG', '104': 'MM', '108': 'BI', '112': 'BY',
  '116': 'KH', '120': 'CM', '124': 'CA', '140': 'CF', '144': 'LK',
  '148': 'TD', '152': 'CL', '156': 'CN', '158': 'TW', '170': 'CO',
  '178': 'CG', '180': 'CD', '188': 'CR', '191': 'HR', '192': 'CU',
  '196': 'CY', '203': 'CZ', '204': 'BJ', '208': 'DK', '214': 'DO',
  '218': 'EC', '222': 'SV', '226': 'GQ', '231': 'ET', '232': 'ER',
  '233': 'EE', '238': 'FK', '242': 'FJ', '246': 'FI', '250': 'FR',
  '260': 'TF', '262': 'DJ', '266': 'GA', '268': 'GE', '270': 'GM',
  '275': 'PS', '276': 'DE', '288': 'GH', '300': 'GR', '304': 'GL',
  '320': 'GT', '324': 'GN', '328': 'GY', '332': 'HT', '340': 'HN',
  '348': 'HU', '352': 'IS', '356': 'IN', '360': 'ID', '364': 'IR',
  '368': 'IQ', '372': 'IE', '376': 'IL', '380': 'IT', '384': 'CI',
  '388': 'JM', '392': 'JP', '398': 'KZ', '400': 'JO', '404': 'KE',
  '408': 'KP', '410': 'KR', '414': 'KW', '417': 'KG', '418': 'LA',
  '422': 'LB', '426': 'LS', '428': 'LV', '430': 'LR', '434': 'LY',
  '440': 'LT', '442': 'LU', '450': 'MG', '454': 'MW', '458': 'MY',
  '466': 'ML', '478': 'MR', '484': 'MX', '496': 'MN', '498': 'MD',
  '499': 'ME', '504': 'MA', '508': 'MZ', '512': 'OM', '516': 'NA',
  '524': 'NP', '528': 'NL', '540': 'NC', '548': 'VU', '554': 'NZ',
  '558': 'NI', '562': 'NE', '566': 'NG', '578': 'NO', '586': 'PK',
  '591': 'PA', '598': 'PG', '600': 'PY', '604': 'PE', '608': 'PH',
  '616': 'PL', '620': 'PT', '624': 'GW', '626': 'TL', '630': 'PR',
  '634': 'QA', '642': 'RO', '643': 'RU', '646': 'RW', '682': 'SA',
  '686': 'SN', '688': 'RS', '694': 'SL', '703': 'SK', '704': 'VN',
  '705': 'SI', '706': 'SO', '710': 'ZA', '716': 'ZW', '724': 'ES',
  '728': 'SS', '729': 'SD', '732': 'EH', '740': 'SR', '748': 'SZ',
  '752': 'SE', '756': 'CH', '760': 'SY', '762': 'TJ', '764': 'TH',
  '768': 'TG', '780': 'TT', '784': 'AE', '788': 'TN', '792': 'TR',
  '795': 'TM', '800': 'UG', '804': 'UA', '807': 'MK', '818': 'EG',
  '826': 'GB', '834': 'TZ', '840': 'US', '854': 'BF', '858': 'UY',
  '860': 'UZ', '862': 'VE', '887': 'YE', '894': 'ZM',
};

const NAME_TO_ALPHA2: Record<string, string> = {
  kosovo: 'XK',
  somaliland: 'SO',
  'n. cyprus': 'CY',
};

export function resolveFeatureAlpha2(
  id?: string | number,
  name?: string
): string | null {
  if (id !== undefined && id !== null) {
    const padded = String(id).padStart(3, '0');
    if (NUMERIC_TO_ALPHA2[padded]) return NUMERIC_TO_ALPHA2[padded];
  }
  const n = (name || '').trim().toLowerCase();
  return NAME_TO_ALPHA2[n] ?? null;
}

export interface ProjectedCountryCandidate {
  country: MapGeoCountryStats;
  sx: number;
  sy: number;
}

export interface PlacedHudLabel {
  country: MapGeoCountryStats;
  anchorX: number;
  anchorY: number;
  labelX: number;
  labelY: number;
  alignRight: boolean;
}

/**
 * Greedy priority-sorted bounding-box collision resolver for active country HUD labels.
 * Higher-activity countries win placement; zooming in allows denser labels cleanly.
 */
export function placeHudLabels(
  candidates: ProjectedCountryCandidate[],
  width: number,
  height: number,
  zoomFactor = 1
): PlacedHudLabel[] {
  const maxLabels = Math.min(36, Math.round(10 + zoomFactor * 8));
  const sorted = [...candidates].sort(
    (a, b) =>
      b.country.requests + b.country.threats * 3 - (a.country.requests + a.country.threats * 3)
  );

  const boxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  const placed: PlacedHudLabel[] = [];
  const padX = 16;
  const boxH = 18;

  for (const item of sorted) {
    if (placed.length >= maxLabels) break;
    if (
      item.sx < 24 ||
      item.sx > width - 24 ||
      item.sy < 24 ||
      item.sy > height - 24
    ) {
      continue;
    }

    const labelTextLen = item.country.name.length + 3;
    const boxW = Math.max(64, Math.min(176, labelTextLen * 6.4 + 14));
    const offsets: Array<{ dx: number; dy: number; alignRight: boolean }> = [
      { dx: 14, dy: -12, alignRight: false },
      { dx: -14 - boxW, dy: -12, alignRight: true },
      { dx: 14, dy: 12, alignRight: false },
      { dx: -14 - boxW, dy: 12, alignRight: true },
    ];

    for (const off of offsets) {
      const x1 = item.sx + off.dx;
      const y1 = item.sy + off.dy - boxH / 2;
      const x2 = x1 + boxW;
      const y2 = y1 + boxH;

      if (x1 < 8 || x2 > width - 8 || y1 < 36 || y2 > height - 38) continue;

      const collides = boxes.some(
        (b) => !(x2 + padX * 0.25 < b.x1 || x1 - padX * 0.25 > b.x2 || y2 + 4 < b.y1 || y1 - 4 > b.y2)
      );
      if (!collides) {
        boxes.push({ x1, y1, x2, y2 });
        placed.push({
          country: item.country,
          anchorX: item.sx,
          anchorY: item.sy,
          labelX: off.alignRight ? x2 : x1,
          labelY: item.sy + off.dy,
          alignRight: off.alignRight,
        });
        break;
      }
    }
  }

  return placed;
}
