import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchTimeline } from '../api';

export default function Wrapped() {
  const [range, setRange] = useState('all');
  const [data, setData] = useState(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    fetchTimeline(range).then(setData).catch(() => setData(null));
  }, [range]);

  if (!data) return <p>Loading your recap...</p>;

  const cards = buildCards(data.wrapped);

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex gap-2">
        {['all', 'month'].map((r) => (
          <button
            key={r}
            onClick={() => {
              setRange(r);
              setIndex(0);
            }}
            className={`px-3 py-1 rounded-full text-sm ${range === r ? 'bg-indigo-500' : 'bg-slate-800'}`}
          >
            {r === 'all' ? 'All time' : 'This month'}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div
          key={index}
          initial={{ x: 80, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: -80, opacity: 0 }}
          className="bg-gradient-to-br from-indigo-600 to-purple-700 rounded-2xl p-10 w-80 text-center"
        >
          <div className="text-sm uppercase tracking-wide opacity-80">{cards[index].label}</div>
          <div className="text-4xl font-bold mt-2">{cards[index].value}</div>
        </motion.div>
      </AnimatePresence>
      <div className="flex gap-3">
        <button
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
          className="px-3 py-1 bg-slate-800 rounded-full disabled:opacity-30"
        >
          Prev
        </button>
        <button
          disabled={index === cards.length - 1}
          onClick={() => setIndex(index + 1)}
          className="px-3 py-1 bg-slate-800 rounded-full disabled:opacity-30"
        >
          Next
        </button>
      </div>
    </div>
  );
}

function buildCards(wrapped) {
  return [
    { label: 'Total sessions', value: wrapped.totalSessions },
    { label: 'Total tokens', value: wrapped.totalTokens.toLocaleString() },
    { label: 'Top skill', value: wrapped.topSkill ? wrapped.topSkill.name : 'None yet' },
    { label: 'Top project', value: wrapped.topProject ? wrapped.topProject.projectDir : 'None yet' },
    { label: 'Busiest day', value: wrapped.busiestDay ? wrapped.busiestDay.date : 'None yet' },
  ];
}
