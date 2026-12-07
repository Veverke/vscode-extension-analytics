/**
 * Best-effort country inference for GitHub profiles.
 *
 * GitHub has no country field: a profile carries a free-text `location`
 * ("Berlin, Germany", "Bangalore", "SF Bay Area", …). This module turns that
 * text into an ISO 3166-1 country when it recognises one, and returns `null`
 * otherwise — the UI must say "unknown" instead of guessing.
 *
 * Matching is whole-word on a normalized string, so "Indianapolis" never
 * matches "India". Aliases are matched longest-first, which is why
 * "south africa" wins over "africa".
 */

interface CountryDefinition {
  /** ISO 3166-1 alpha-2 code. */
  code: string;
  /** English display name shown in the UI. */
  name: string;
  /**
   * Alternative spellings, abbreviations and cities people commonly put in
   * their profile location instead of the country name.
   */
  aliases?: readonly string[];
}

/** A resolved country. */
export interface CountryMatch {
  /** ISO 3166-1 alpha-2 code, upper-case. */
  code: string;
  /** English display name. */
  name: string;
}

const COUNTRIES: readonly CountryDefinition[] = [
  { code: 'AR', name: 'Argentina', aliases: ['buenos aires'] },
  { code: 'AT', name: 'Austria', aliases: ['vienna', 'wien', 'graz', 'linz'] },
  {
    code: 'AU',
    name: 'Australia',
    aliases: ['sydney', 'melbourne', 'brisbane', 'perth', 'adelaide', 'canberra', 'new south wales'],
  },
  { code: 'BD', name: 'Bangladesh', aliases: ['dhaka'] },
  {
    code: 'BE',
    name: 'Belgium',
    aliases: ['belgie', 'belgique', 'brussels', 'bruxelles', 'antwerp', 'ghent'],
  },
  { code: 'BG', name: 'Bulgaria', aliases: ['sofia'] },
  { code: 'BR', name: 'Brazil', aliases: ['brasil', 'sao paulo', 'rio de janeiro'] },
  { code: 'BY', name: 'Belarus', aliases: ['minsk'] },
  {
    code: 'CA',
    name: 'Canada',
    aliases: ['toronto', 'vancouver', 'montreal', 'ottawa', 'calgary', 'quebec'],
  },
  {
    code: 'CH',
    name: 'Switzerland',
    aliases: ['schweiz', 'suisse', 'zurich', 'geneva', 'basel', 'lausanne'],
  },
  { code: 'CL', name: 'Chile', aliases: ['santiago'] },
  {
    code: 'CN',
    name: 'China',
    aliases: [
      "people's republic of china",
      'prc',
      'beijing',
      'peking',
      'shanghai',
      'shenzhen',
      'guangzhou',
      'hangzhou',
      'chengdu',
    ],
  },
  { code: 'CO', name: 'Colombia', aliases: ['bogota', 'medellin'] },
  { code: 'CZ', name: 'Czechia', aliases: ['czech republic', 'prague', 'praha', 'brno'] },
  {
    code: 'DE',
    name: 'Germany',
    aliases: [
      'deutschland',
      'berlin',
      'munich',
      'hamburg',
      'frankfurt',
      'cologne',
      'stuttgart',
      'dusseldorf',
      'leipzig',
    ],
  },
  { code: 'DK', name: 'Denmark', aliases: ['danmark', 'copenhagen', 'aarhus'] },
  { code: 'EE', name: 'Estonia', aliases: ['tallinn'] },
  { code: 'EG', name: 'Egypt', aliases: ['cairo'] },
  {
    code: 'ES',
    name: 'Spain',
    aliases: ['espana', 'madrid', 'barcelona', 'valencia', 'seville', 'bilbao'],
  },
  { code: 'FI', name: 'Finland', aliases: ['suomi', 'helsinki', 'espoo', 'tampere'] },
  {
    code: 'FR',
    name: 'France',
    aliases: ['paris', 'lyon', 'marseille', 'toulouse', 'nantes', 'bordeaux', 'lille'],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    aliases: [
      'uk',
      'u k',
      'great britain',
      'britain',
      'england',
      'scotland',
      'wales',
      'northern ireland',
      'london',
      'manchester',
      'edinburgh',
      'glasgow',
      'birmingham',
      'leeds',
      'bristol',
    ],
  },
  { code: 'GE', name: 'Georgia', aliases: ['tbilisi'] },
  { code: 'GR', name: 'Greece', aliases: ['hellas', 'athens', 'thessaloniki'] },
  { code: 'HK', name: 'Hong Kong', aliases: ['hong kong sar'] },
  { code: 'HR', name: 'Croatia', aliases: ['hrvatska', 'zagreb'] },
  { code: 'HU', name: 'Hungary', aliases: ['magyarorszag', 'budapest'] },
  { code: 'ID', name: 'Indonesia', aliases: ['jakarta', 'bandung', 'surabaya'] },
  { code: 'IE', name: 'Ireland', aliases: ['eire', 'dublin', 'cork', 'galway'] },
  {
    code: 'IL',
    name: 'Israel',
    aliases: ['tel aviv', 'jerusalem', 'haifa', 'beer sheva', 'herzliya'],
  },
  {
    code: 'IN',
    name: 'India',
    aliases: [
      'bangalore',
      'bengaluru',
      'mumbai',
      'new delhi',
      'delhi',
      'hyderabad',
      'chennai',
      'pune',
      'kolkata',
      'ahmedabad',
      'noida',
      'gurgaon',
      'gurugram',
    ],
  },
  { code: 'IR', name: 'Iran', aliases: ['tehran'] },
  { code: 'IS', name: 'Iceland', aliases: ['reykjavik'] },
  {
    code: 'IT',
    name: 'Italy',
    aliases: ['italia', 'rome', 'roma', 'milan', 'milano', 'turin', 'naples', 'florence'],
  },
  {
    code: 'JP',
    name: 'Japan',
    aliases: ['nippon', 'tokyo', 'osaka', 'kyoto', 'yokohama', 'fukuoka', 'sapporo'],
  },
  { code: 'KE', name: 'Kenya', aliases: ['nairobi'] },
  { code: 'KP', name: 'North Korea', aliases: ['north korea', 'dprk', 'pyongyang'] },
  {
    code: 'KR',
    name: 'South Korea',
    aliases: ['korea', 'republic of korea', 'seoul', 'busan', 'incheon'],
  },
  { code: 'KZ', name: 'Kazakhstan', aliases: ['almaty', 'astana'] },
  { code: 'LT', name: 'Lithuania', aliases: ['vilnius'] },
  { code: 'LU', name: 'Luxembourg' },
  { code: 'LV', name: 'Latvia', aliases: ['riga'] },
  { code: 'MA', name: 'Morocco', aliases: ['casablanca', 'rabat', 'marrakesh'] },
  { code: 'MD', name: 'Moldova', aliases: ['chisinau'] },
  { code: 'MX', name: 'Mexico', aliases: ['mexico city', 'cdmx', 'guadalajara', 'monterrey'] },
  { code: 'MY', name: 'Malaysia', aliases: ['kuala lumpur', 'penang', 'johor bahru'] },
  { code: 'NG', name: 'Nigeria', aliases: ['lagos', 'abuja'] },
  {
    code: 'NL',
    name: 'Netherlands',
    aliases: [
      'the netherlands',
      'nederland',
      'holland',
      'amsterdam',
      'rotterdam',
      'the hague',
      'den haag',
      'utrecht',
      'eindhoven',
    ],
  },
  { code: 'NO', name: 'Norway', aliases: ['norge', 'oslo', 'bergen', 'trondheim'] },
  { code: 'NP', name: 'Nepal', aliases: ['kathmandu'] },
  {
    code: 'NZ',
    name: 'New Zealand',
    aliases: ['aotearoa', 'auckland', 'wellington', 'christchurch'],
  },
  { code: 'PH', name: 'Philippines', aliases: ['pilipinas', 'manila', 'cebu', 'quezon city'] },
  { code: 'PK', name: 'Pakistan', aliases: ['karachi', 'lahore', 'islamabad', 'rawalpindi'] },
  {
    code: 'PL',
    name: 'Poland',
    aliases: ['polska', 'warsaw', 'warszawa', 'krakow', 'wroclaw', 'gdansk'],
  },
  { code: 'PT', name: 'Portugal', aliases: ['lisbon', 'lisboa', 'porto'] },
  { code: 'QA', name: 'Qatar', aliases: ['doha'] },
  {
    code: 'RO',
    name: 'Romania',
    aliases: ['bucharest', 'bucuresti', 'cluj-napoca', 'timisoara'],
  },
  { code: 'RS', name: 'Serbia', aliases: ['srbija', 'belgrade', 'beograd', 'novi sad'] },
  {
    code: 'RU',
    name: 'Russia',
    aliases: ['russian federation', 'moscow', 'saint petersburg', 'st petersburg', 'novosibirsk'],
  },
  { code: 'SA', name: 'Saudi Arabia', aliases: ['riyadh', 'jeddah'] },
  { code: 'SE', name: 'Sweden', aliases: ['sverige', 'stockholm', 'gothenburg', 'malmo'] },
  { code: 'SG', name: 'Singapore' },
  { code: 'SI', name: 'Slovenia', aliases: ['slovenija', 'ljubljana'] },
  { code: 'SK', name: 'Slovakia', aliases: ['slovensko', 'bratislava'] },
  { code: 'TH', name: 'Thailand', aliases: ['bangkok', 'chiang mai'] },
  { code: 'TR', name: 'Turkiye', aliases: ['turkey', 'istanbul', 'ankara', 'izmir'] },
  { code: 'TW', name: 'Taiwan', aliases: ['taipei', 'hsinchu', 'kaohsiung'] },
  {
    code: 'UA',
    name: 'Ukraine',
    aliases: ['ukraina', 'kyiv', 'kiev', 'lviv', 'kharkiv', 'odesa', 'odessa'],
  },
  {
    code: 'US',
    name: 'United States',
    aliases: [
      'usa',
      'u s',
      'u s a',
      'us',
      'united states of america',
      'america',
      'new york',
      'nyc',
      'san francisco',
      'sf bay area',
      'bay area',
      'seattle',
      'los angeles',
      'chicago',
      'boston',
      'austin',
      'denver',
      'atlanta',
      'dallas',
      'houston',
      'miami',
      'philadelphia',
      'portland',
      'san diego',
      'san jose',
      'silicon valley',
      'washington dc',
    ],
  },
  { code: 'UZ', name: 'Uzbekistan', aliases: ['tashkent'] },
  {
    code: 'VN',
    name: 'Vietnam',
    aliases: ['viet nam', 'hanoi', 'ho chi minh city', 'saigon', 'da nang'],
  },
  {
    code: 'ZA',
    name: 'South Africa',
    aliases: ['cape town', 'johannesburg', 'pretoria', 'durban'],
  },
];

interface CountryAliasEntry extends CountryMatch {
  /** Normalized alias, ready for whole-word matching. */
  alias: string;
}

/**
 * Normalizes free text to `" lower case words "` with a leading and trailing
 * space, so a plain `includes(' alias ')` is a whole-word match.
 */
function normalizeLocation(value: string): string {
  const words = value
    .normalize('NFD')
    // Strip combining diacritics: "Zürich" and "Zurich" must match.
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // "U.S.A." → "u s a"; "São Paulo" → "sao paulo"
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return words ? ` ${words} ` : ' ';
}

/**
 * Every alias of every country, longest first, so the most specific match wins
 * ("south africa" before "africa", "north korea" before "korea").
 */
const COUNTRY_ALIASES: readonly CountryAliasEntry[] = COUNTRIES.flatMap((country) =>
  [country.name, ...(country.aliases ?? [])]
    .map((alias) => ({
      code: country.code,
      name: country.name,
      alias: normalizeLocation(alias).trim(),
    }))
    .filter((entry) => entry.alias !== '')
).sort((a, b) => b.alias.length - a.alias.length);

/**
 * Infers a country from a free-text GitHub profile location.
 *
 * @param location - Raw `location` value from the GitHub profile.
 * @returns The matched country, or `null` when the text names no known country.
 */
export function resolveCountry(location: string | null | undefined): CountryMatch | null {
  if (!location) return null;
  const normalized = normalizeLocation(location);
  if (normalized.trim() === '') return null;

  for (const entry of COUNTRY_ALIASES) {
    if (normalized.includes(` ${entry.alias} `)) {
      return { code: entry.code, name: entry.name };
    }
  }
  return null;
}

/**
 * Regional-indicator flag emoji for an ISO 3166-1 alpha-2 code (`DE` → 🇩🇪).
 * Returns an empty string for anything that is not a two-letter code.
 */
export function countryFlag(code: string | null | undefined): string {
  const upper = (code ?? '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) return '';
  return String.fromCodePoint(
    ...[...upper].map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 'A'.charCodeAt(0))
  );
}

