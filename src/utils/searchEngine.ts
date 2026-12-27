import { LocationItem } from '../types/navigator';

interface SearchResult {
  location: LocationItem;
  score: number;
  matchedReason?: string;
}

const STOP_WORDS = new Set([
  'show', 'me', 'the', 'where', 'is', 'find', 'explore', 'get', 'to', 'how',
  'do', 'i', 'can', 'take', 'look', 'for', 'want', 'about', 'a', 'an', 'in',
  'at', 'near', 'please', 'tell', 'gniot', 'campus'
]);

const SYNONYMS: Record<string, string[]> = {
  'library': ['shriram library', 'reading room', 'books', 'study', 'journals'],
  'auditorium': ['seminar hall', 'moot court', 'hall', 'stage'],
  'lab': ['ai computer lab', 'podcast room', 'chemistry lab', 'computer lab'],
  'coding': ['ai computer lab', 'computer lab', 'block-c'],
  'ai': ['ai computer lab', 'computing'],
  'court': ['moot court', 'law'],
  'food': ['canteen', 'cafeteria', 'dining'],
  'cafe': ['canteen', 'cafeteria'],
  'lunch': ['canteen', 'cafeteria'],
  'hostel': ['hostel', 'residence', 'dorm', 'rooms', 'accommodation'],
  'entrance': ['entrance', 'main entrance', 'gate-01', 'main gate'],
  'gate': ['entrance', 'exit gate', 'main entrance'],
  'mba': ['gims pgdm', 'pgdm building', 'computer lab'],
  'management': ['gims pgdm', 'pgdm building'],
  'books': ['shriram library', 'reading room'],
  'metro': ['metro station - knowledge park 2', 'transit']
};

/** One wrong, missing, extra or swapped letter, e.g. "libary" for "library". */
function isOneEditAway(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const restA = a.slice(i), restB = b.slice(i);
  return restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1)
    || (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2));
}

function correctSpelling(token: string, vocabulary: Set<string>): string {
  if (token.length < 5 || [...vocabulary].some(w => w.startsWith(token))) return token;
  return [...vocabulary].find(w => w.length >= 5 && isOneEditAway(token, w)) ?? token;
}

/** Short words must match whole words ("bus" is not "business"); longer ones match word starts. */
function hasWord(text: string, token: string): boolean {
  return text.split(/[^a-z0-9]+/).some(w => (token.length < 4 ? w === token : w.startsWith(token))) || (token.includes('-') && text.includes(token));
}

export function performNaturalSearch(query: string, locations: LocationItem[]): SearchResult[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return locations.map(l => ({ location: l, score: 1 }));
  }

  // Tokenize & normalize
  const rawTokens = trimmed
    .replace(/[^\w\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const meaningfulTokens = rawTokens.filter(t => !STOP_WORDS.has(t));
  const vocabulary = new Set(Object.keys(SYNONYMS));
  for (const l of locations) `${l.name} ${l.tags.join(' ')}`.toLowerCase().split(/[^a-z0-9]+/).forEach(w => vocabulary.add(w));
  const searchTokens = (meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens).map(t => correctSpelling(t, vocabulary));

  // Expand with synonyms
  const expandedTokens = new Set<string>(searchTokens);
  for (const token of searchTokens) {
    for (const [key, synList] of Object.entries(SYNONYMS)) {
      if (token === key || token.includes(key)) {
        synList.forEach(s => expandedTokens.add(s));
      }
    }
  }

  const results: SearchResult[] = [];

  for (const loc of locations) {
    let score = 0;
    let matchReason = '';

    const nameLower = loc.name.toLowerCase();
    const catLower = loc.category.toLowerCase();
    const descLower = loc.description.toLowerCase();
    const bldgLower = loc.buildingName.toLowerCase();
    const tagsLower = loc.tags.map(t => t.toLowerCase());

    // 1. Full string exact match or starts with
    if (nameLower === trimmed) {
      score += 100;
      matchReason = 'Exact name match';
    } else if (nameLower.startsWith(trimmed)) {
      score += 60;
      matchReason = 'Name starts with query';
    } else if (nameLower.includes(trimmed)) {
      score += 40;
      matchReason = 'Name contains query';
    }

    // 2. Token evaluation
    for (const token of searchTokens) {
      if (hasWord(nameLower, token)) {
        score += 25;
        if (!matchReason) matchReason = `Matched name '${token}'`;
      }
      if (tagsLower.some(t => hasWord(t, token))) {
        score += 20;
        if (!matchReason) matchReason = `Matched tag '${token}'`;
      }
      if (hasWord(bldgLower, token)) {
        score += 15;
        if (!matchReason) matchReason = `Located in '${loc.buildingName}'`;
      }
      if (hasWord(catLower, token)) {
        score += 12;
        if (!matchReason) matchReason = `In category '${loc.category}'`;
      }
      if (hasWord(descLower, token)) {
        score += 5;
        if (!matchReason) matchReason = `Matched description keywords`;
      }
    }

    // 3. Synonym evaluation
    for (const expToken of expandedTokens) {
      if (expToken !== trimmed && (nameLower.includes(expToken) || tagsLower.includes(expToken))) {
        score += 15;
        if (!matchReason) matchReason = `Matched related concept '${expToken}'`;
      }
    }

    if (score > 0) {
      results.push({ location: loc, score, matchedReason: matchReason });
    }
  }

  // Sort descending by score
  results.sort((a, b) => b.score - a.score);
  return results;
}
