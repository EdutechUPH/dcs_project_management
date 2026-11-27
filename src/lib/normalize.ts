// src/lib/normalize.ts
//
// Shared text & identity normalization helpers used across Lecturers, Faculties,
// Study Programs, University Units, and Design Types to prevent invisible-character
// typos and accidental duplicate records.

/**
 * Trim leading/trailing whitespace, strip zero-width / BOM / soft-hyphen characters
 * (e.g. `\u200B` pasted from WhatsApp/Word/web), replace non-breaking spaces, and
 * collapse repeated internal whitespace.
 */
export function cleanText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalize an email address for storage/matching; returns null when blank. */
export function cleanEmail(raw: string | null | undefined): string | null {
  const cleaned = cleanText(raw).toLowerCase();
  return cleaned.length > 0 ? cleaned : null;
}

/** Case-insensitive, whitespace-clean key for non-person entities (faculties, prodi, etc.). */
export function canonicalEntityName(raw: string | null | undefined): string {
  return cleanText(raw).toLowerCase();
}

const PREFIX_TITLE_RE =
  /^(?:prof|dr|drs|dra|ir|ns|apt|pdt|ps|bpk|ibu|mr|mrs|ms|eng|h|hj)\.?\s+/i;

/**
 * Tokens that represent Indonesian / international academic degree suffixes
 * (e.g. S.Kom., S.I.Kom., M.Psi., M.Th., M.Pd., Ph.D., C.CC., C.PS., M.Sc.).
 */
const DEGREE_TOKEN_RE =
  /^(?:(?:[sdm]|sp[0-9]?|ph|ed|dr|ir|ns|apt|c)\.[a-z0-9.]+|[a-z]{1,2}\.[a-z]{1,4}\.?|phd|msc|mba|med|mph|mpd|mpsi|mth|mmin|mkom|mikom|mh|mm|mt|se|sh|st|skom|sikom|sth|spd|spsi|sked|skep|eng)$/i;

/**
 * Produce a title- and degree-stripped lowercase person name for duplicate detection.
 *
 * Examples:
 *   "Dr. Yusak Novanto, M.Psi.\u200b" -> "yusak novanto"
 *   "Dr. Eng. Ir. Pujianto Yugopuspito, M.Sc" -> "pujianto yugopuspito"
 *   "Stephanie Bella Saputri S.I.Kom., M.I.Kom., C.CC., C.PS" -> "stephanie bella saputri"
 *   " Fransisca Handy Barazaini W" -> "fransisca handy barazaini w"
 */
export function canonicalPersonName(raw: string | null | undefined): string {
  let text = cleanText(raw);
  if (!text) return '';

  // 1. Strip everything after the first comma when the suffix contains degrees/abbreviations
  const commaIdx = text.indexOf(',');
  if (commaIdx > 0) {
    const before = text.slice(0, commaIdx).trim();
    const after = text.slice(commaIdx + 1).trim();
    // If the part before the comma has at least 2 words (or a title + word) and the part after
    // contains a dot or short degree tokens, treat the comma tail as academic degrees.
    if (before.length >= 3 && (/[.]/.test(after) || after.split(/[\s,]+/).every(t => t.length <= 5))) {
      text = before;
    }
  }

  // 2. Repeatedly strip leading titles (Dr., Prof., Ir., Eng., etc.)
  let prev = '';
  while (text !== prev) {
    prev = text;
    text = text.replace(PREFIX_TITLE_RE, '').trim();
  }

  // 3. Remove trailing degree tokens even when written without a comma
  const tokens = text
    .replace(/[,;()]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  while (tokens.length > 1 && DEGREE_TOKEN_RE.test(tokens[tokens.length - 1])) {
    tokens.pop();
  }

  return tokens
    .join(' ')
    .replace(/[^a-z0-9\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export interface PersonCandidate {
  id: number;
  name: string;
  email: string | null;
}

export type NameMatchResult<T extends PersonCandidate> = {
  item: T;
  kind: 'exact' | 'similar';
};

/**
 * Find existing lecturers whose canonical name matches or strongly overlaps `candidateName`.
 * Avoids false positives on common single first names (e.g. "Lenny Harefa" vs "Lenny Theresia Marie").
 */
export function findPotentialNameMatches<T extends PersonCandidate>(
  candidateName: string,
  existing: readonly T[],
  excludeId?: number,
): NameMatchResult<T>[] {
  const target = canonicalPersonName(candidateName);
  if (target.length < 3) return [];

  const targetWords = target.split(' ').filter(w => w.length >= 2);
  const matches: NameMatchResult<T>[] = [];

  for (const item of existing) {
    if (excludeId != null && item.id === excludeId) continue;
    const other = canonicalPersonName(item.name);
    if (!other) continue;

    if (other === target) {
      matches.push({ item, kind: 'exact' });
      continue;
    }

    // Sub-name match: require at least 2 meaningful words in the shorter name, and all of them
    // must appear in the longer name (e.g. "Fransisca Handy" matches "Fransisca Handy Barazaini W").
    const otherWords = other.split(' ').filter(w => w.length >= 2);
    const [shorter, longer] =
      targetWords.length <= otherWords.length
        ? [targetWords, otherWords]
        : [otherWords, targetWords];

    if (shorter.length >= 2) {
      const longerSet = new Set(longer);
      if (shorter.every(w => longerSet.has(w))) {
        matches.push({ item, kind: 'similar' });
      }
    }
  }

  return matches.sort((a, b) => (a.kind === 'exact' ? -1 : b.kind === 'exact' ? 1 : 0));
}

/**
 * Group potential duplicate lecturers (same canonical name OR same non-empty email)
 * for Admin duplicate alerts.
 */
export function findDuplicateLecturerGroups<T extends PersonCandidate>(
  lecturers: readonly T[],
): { reason: string; items: T[] }[] {
  const byName = new Map<string, T[]>();
  const byEmail = new Map<string, T[]>();

  for (const l of lecturers) {
    const cname = canonicalPersonName(l.name);
    if (cname.length >= 3) {
      const list = byName.get(cname) ?? [];
      list.push(l);
      byName.set(cname, list);
    }
    const cemail = cleanEmail(l.email);
    if (cemail) {
      const list = byEmail.get(cemail) ?? [];
      list.push(l);
      byEmail.set(cemail, list);
    }
  }

  const seenKey = new Set<string>();
  const groups: { reason: string; items: T[] }[] = [];

  for (const [email, items] of byEmail.entries()) {
    if (items.length < 2) continue;
    const key = items.map(i => i.id).sort((a, b) => a - b).join(',');
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    groups.push({ reason: `Same email (${email})`, items });
  }

  for (const [name, items] of byName.entries()) {
    if (items.length < 2) continue;
    const key = items.map(i => i.id).sort((a, b) => a - b).join(',');
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    groups.push({ reason: `Same or similar name ("${name}")`, items });
  }

  return groups;
}
