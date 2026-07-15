import { useEffect, useState } from 'react';
import { fetchSkills } from '../api';

const RARITY_COLOR = {
  uncaught: 'bg-slate-900 opacity-40',
  common: 'bg-slate-700',
  rare: 'bg-emerald-700',
  epic: 'bg-purple-700',
  legendary: 'bg-amber-500',
};

export default function Collection() {
  const [data, setData] = useState(null);

  useEffect(() => {
    fetchSkills().then(setData).catch(() => setData(null));
  }, []);

  if (!data) return <p>Loading your collection...</p>;

  const cards = [...data.skills, ...data.plugins];

  return (
    <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
      {cards.map((c) => (
        <div key={`${c.type}-${c.id}`} className={`rounded-xl p-4 ${RARITY_COLOR[c.rarity]}`}>
          <div className="text-xs uppercase text-slate-300">{c.type}</div>
          <div className="font-semibold break-words">{c.id}</div>
          <div className="text-xs mt-2">{c.caught ? `${c.usageCount}× used` : 'Not yet caught'}</div>
        </div>
      ))}
    </div>
  );
}
