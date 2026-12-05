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
  'room': ['reading room', 'podcast room', 'music room', 'classroom', 'board room'],
  'entrance': ['entrance', 'main entrance', 'gate-01', 'main gate'],
  'gate': ['entrance', 'exit gate', 'main entrance'],
  'mba': ['gims pgdm', 'pgdm building', 'computer lab'],
  'management': ['gims pgdm', 'pgdm building'],
  'books': ['shriram library', 'reading room'],
  'drone': ['aerial view', 'skyview'],
  'metro': ['metro station - knowledge park 2', 'transit']
};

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
  const searchTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;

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
      if (nameLower.includes(token)) {
        score += 25;
        if (!matchReason) matchReason = `Matched name '${token}'`;
      }
      if (tagsLower.some(t => t.includes(token))) {
        score += 20;
        if (!matchReason) matchReason = `Matched tag '${token}'`;
      }
      if (bldgLower.includes(token)) {
        score += 15;
        if (!matchReason) matchReason = `Located in '${loc.buildingName}'`;
      }
      if (catLower.includes(token)) {
        score += 12;
        if (!matchReason) matchReason = `In category '${loc.category}'`;
      }
      if (descLower.includes(token)) {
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

    // 4. Boost 360° tour available locations
    if (loc.virtualTourAvailable && score > 0) {
      score += 2;
    }

    if (score > 0) {
      results.push({ location: loc, score, matchedReason: matchReason });
    }
  }

  // Sort descending by score
  results.sort((a, b) => b.score - a.score);
  return results;
}
