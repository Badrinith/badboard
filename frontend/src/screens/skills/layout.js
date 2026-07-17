// 6 colors: families beyond the 6th reuse a color when given the full list.
const PALETTE = ['--amber', '--teal', '--violet', '--good', '--warn', '--crit'];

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

export function radiusFor(usageCount) {
  return clamp(3 + usageCount * 1.3, 3, 9);
}

export function computeLayout(skills) {
  const families = Array.from(new Set(skills.map((s) => s.family))).sort();
  const nodes = [];

  families.forEach((family, fi) => {
    const members = skills.filter((s) => s.family === family).sort((a, b) => a.id.localeCompare(b.id));
    const single = families.length === 1;
    const angle = single ? 0 : (2 * Math.PI * fi) / families.length - Math.PI / 2;
    const anchorRadius = single ? 0 : 30;
    const anchorX = 50 + Math.cos(angle) * anchorRadius;
    const anchorY = 50 + Math.sin(angle) * anchorRadius;

    members.forEach((skill, mi) => {
      const spread = members.length <= 1 ? 0 : 20;
      const subAngle = (2 * Math.PI * mi) / members.length;
      const x = clamp(anchorX + Math.cos(subAngle) * spread, 10, 90);
      const y = clamp(anchorY + Math.sin(subAngle) * spread, 10, 90);
      nodes.push({ id: skill.id, family, x, y, r: radiusFor(skill.usageCount), color: colorForFamily(family, families) });
    });
  });

  return nodes;
}
