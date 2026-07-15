import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchSummary } from '../api';

const MASCOT_EMOJI = {
  energized: '🤩',
  content: '🙂',
  sleepy: '😴',
  dormant: '👻',
};

export default function Home() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    fetchSummary().then(setSummary).catch(() => setSummary(null));
  }, []);

  if (!summary) return <p>Loading your Claude companion...</p>;

  return (
    <div className="flex flex-col items-center gap-6">
      <motion.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="text-8xl"
      >
        {MASCOT_EMOJI[summary.mascotState] || '🙂'}
      </motion.div>
      <p className="text-lg capitalize">{summary.mascotState}</p>
      <div className="grid grid-cols-2 gap-4 text-center">
        <Stat label="Streak" value={`${summary.streak} days`} />
        <Stat label="Level" value={summary.level} />
        <Stat label="Sessions today" value={summary.todayStats.sessions} />
        <Stat label="Sessions this week" value={summary.weekStats.sessions} />
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="bg-slate-900 rounded-xl px-6 py-4">
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-slate-400 uppercase">{label}</div>
    </div>
  );
}
