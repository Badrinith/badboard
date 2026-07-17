const crypto = require('crypto');

const MONTHS = {
  jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06',
  jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12',
};

function severityFor(line) {
  if (line.includes('🔴')) return 'blocker';
  if (line.includes('🟠')) return 'high';
  if (line.includes('🟡')) return 'medium';
  if (line.includes('🟢')) return 'low';
  const l = line.toLowerCase();
  if (l.includes('blocking') || l.includes('blocker')) return 'blocker';
  if (l.includes('remaining') || l.includes('missing') || l.includes('next step')) return 'high';
  if (l.includes('pending') || l.includes('todo')) return 'medium';
  return 'none';
}

function parseDueDate(text, nowYear) {
  const dates = [];

  // Find all ISO dates (YYYY-MM-DD)
  const isoMatches = text.matchAll(/(\d{4})-(\d{2})-(\d{2})/g);
  for (const iso of isoMatches) {
    dates.push(`${iso[1]}-${iso[2]}-${iso[3]}`);
  }

  // Find all month-name dates
  const monthMatches = text.matchAll(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?/gi);
  for (const m of monthMatches) {
    const mm = MONTHS[m[1].toLowerCase().slice(0, 3)];
    const dd = String(m[2]).padStart(2, '0');
    const yyyy = m[3] || String(nowYear);
    dates.push(`${yyyy}-${mm}-${dd}`);
  }

  // Return the latest date by string comparison (ISO dates sort correctly as strings)
  if (dates.length === 0) return null;
  return dates.sort().pop();
}

function hashId(sourceFile, text) {
  return crypto.createHash('sha1').update(`${sourceFile}::${text.trim()}`).digest('hex').slice(0, 12);
}

function cleanTitle(raw) {
  return raw
    .replace(/^[-*]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^\[[ xX]\]\s+/, '')
    .replace(/[🔴🟠🟡🟢]/g, '')
    .replace(/\*\*/g, '')
    .trim();
}

function extractPendingItems(text, sourceFile, project) {
  const items = [];
  const nowYear = new Date().getFullYear();
  let heading = null;
  let headingSeverity = 'none';

  for (const rawLine of text.split('\n')) {
    const line = rawLine.trimEnd();
    const h = line.match(/^#{1,6}\s+(.*)$/);
    if (h) {
      heading = cleanTitle(h[1]);
      headingSeverity = severityFor(h[1]);
      continue;
    }

    const cb = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
    if (cb) {
      const title = cleanTitle(cb[2]);
      if (!title) continue;
      items.push({
        id: hashId(sourceFile, `${heading || ''}::${title}`),
        title, project, sourceFile, heading,
        severity: severityFor(line),
        dueDate: parseDueDate(line, nowYear),
        checked: cb[1].toLowerCase() === 'x',
        kind: 'checkbox',
      });
      continue;
    }

    const bullet = line.match(/^\s*(?:[-*]\s+|\d+\.\s+)(.*)$/);
    if (bullet) {
      const lineSev = severityFor(line);
      const sev = lineSev !== 'none' ? lineSev : headingSeverity;
      if (sev === 'none') continue; // only keep severity-signalled bullets
      const title = cleanTitle(bullet[1]);
      if (!title) continue;
      items.push({
        id: hashId(sourceFile, `${heading || ''}::${title}`),
        title, project, sourceFile, heading,
        severity: sev,
        dueDate: parseDueDate(line, nowYear),
        checked: null,
        kind: 'severity',
      });
    }
  }
  return items;
}

module.exports = { severityFor, parseDueDate, hashId, extractPendingItems };
