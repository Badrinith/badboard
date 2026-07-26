// 6 colors: families beyond the 6th reuse a color when given the full list.
const PALETTE = ['--amber', '--teal', '--violet', '--good', '--warn', '--crit'];

// Radial-hub geometry, in viewBox units (the map is a 0..100 square).
const CENTER = 50;
const RING_MIN = 21;   // clear of the hub readout in the middle
const RING_MAX = 40;   // keeps every node inside the 10..90 margin
const MAX_RINGS = 6;
const NODE_PITCH = 17; // arc distance we want between neighbours, in viewBox units

function hashString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

export function shortName(id) {
  const idx = id.indexOf(':');
  return idx === -1 ? id : id.slice(idx + 1);
}

export function colorForFamily(family, allFamilies = null) {
  const pos = allFamilies ? allFamilies.indexOf(family) : -1;
  const idx = pos === -1 ? hashString(family) % PALETTE.length : pos % PALETTE.length;
  return `var(${PALETTE[idx]})`;
}

// Node radius in viewBox units. Kept small: on a 100-unit square with three
// rings of nodes, anything bigger and the halos merge into one blob.
export function radiusFor(usageCount) {
  return clamp(1.6 + usageCount * 0.42, 1.6, 4);
}

// Radii for a given ring count, spread evenly across the usable band.
function radiiFor(ringCount) {
  if (ringCount <= 1) return [RING_MIN];
  const step = (RING_MAX - RING_MIN) / (ringCount - 1);
  return Array.from({ length: ringCount }, (_, k) => RING_MIN + k * step);
}

function capacity(radius) {
  return Math.max(4, Math.floor((2 * Math.PI * radius) / NODE_PITCH));
}

/**
 * Ring geometry for `count` nodes: use the fewest rings that can hold them all
 * at a comfortable pitch, then share the nodes out in proportion to each ring's
 * circumference — so no ring ends up with a single lonely node.
 */
export function ringLayout(count) {
  if (count <= 0) return { radii: [], counts: [] };

  let radii = radiiFor(MAX_RINGS);
  for (let r = 1; r <= MAX_RINGS; r++) {
    const candidate = radiiFor(r);
    if (candidate.reduce((sum, rad) => sum + capacity(rad), 0) >= count) {
      radii = candidate;
      break;
    }
  }

  const caps = radii.map(capacity);
  const capSum = caps.reduce((a, b) => a + b, 0) || 1;
  const counts = caps.map((c) => Math.round((count * c) / capSum));
  // Rounding drift lands on the outermost ring, which has the most room.
  counts[counts.length - 1] += count - counts.reduce((a, b) => a + b, 0);
  while (counts.length > 1 && counts[counts.length - 1] <= 0) {
    const spill = counts.pop();
    radii.pop();
    counts[counts.length - 1] += spill;
  }
  return { radii, counts };
}

/** How many nodes sit on each ring. */
export function ringPlan(count) {
  return ringLayout(count).counts;
}

/**
 * Radial Hub layout — the direction picked from the constellation showcase.
 * Most-used skills orbit closest to the hub, least-used sit on the outer rings.
 * Positions are deterministic, so labels never jitter and the motion can stay
 * pure CSS (orbit guides sweep, halos breathe, links pulse).
 */
export function computeLayout(skills) {
  const families = Array.from(new Set(skills.map((s) => s.family))).sort();
  const ordered = [...skills].sort(
    (a, b) => b.usageCount - a.usageCount || a.id.localeCompare(b.id)
  );

  if (ordered.length === 1) {
    const only = ordered[0];
    return [{
      id: only.id, family: only.family, ring: 0, ringR: 0, angle: 0, x: CENTER, y: CENTER,
      r: radiusFor(only.usageCount), color: colorForFamily(only.family, families),
    }];
  }

  const { radii, counts } = ringLayout(ordered.length);
  const nodes = [];
  let cursor = 0;

  counts.forEach((size, k) => {
    const rad = radii[k];
    const members = ordered.slice(cursor, cursor + size);
    cursor += size;
    members.forEach((skill, j) => {
      // Half-step offset per ring so neighbouring rings never line up radially.
      const angle =
        -Math.PI / 2 + (2 * Math.PI * j) / members.length + (k * Math.PI) / members.length;
      nodes.push({
        id: skill.id,
        family: skill.family,
        ring: k,
        ringR: rad,
        angle,
        x: clamp(CENTER + Math.cos(angle) * rad, 10, 90),
        y: clamp(CENTER + Math.sin(angle) * rad, 10, 90),
        r: radiusFor(skill.usageCount),
        color: colorForFamily(skill.family, families),
      });
    });
  });

  return nodes;
}

/** Radii of the orbit guides drawn behind `count` nodes. */
export function ringRadii(count) {
  return ringLayout(count).radii;
}
