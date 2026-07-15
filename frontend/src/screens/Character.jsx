import { useEffect, useState } from 'react';
import { fetchSummary, fetchProjects, fetchTimeline } from '../api';

export default function Character() {
  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState([]);
  const [achievements, setAchievements] = useState([]);

  useEffect(() => {
    fetchSummary().then(setSummary).catch(() => setSummary(null));
    fetchProjects().then(setProjects).catch(() => setProjects([]));
    fetchTimeline('all')
      .then((d) => setAchievements(d.achievements))
      .catch(() => setAchievements([]));
  }, []);

  if (!summary) return <p>Loading character sheet...</p>;

  const progress = Math.min(100, Math.round((summary.xp / summary.xpForNextLevel) * 100));

  return (
    <div className="flex flex-col gap-8 max-w-2xl">
      <div>
        <div className="flex justify-between text-sm mb-1">
          <span>Level {summary.level}</span>
          <span>
            {summary.xp} / {summary.xpForNextLevel} XP
          </span>
        </div>
        <div className="w-full bg-slate-800 rounded-full h-4 overflow-hidden">
          <div className="bg-indigo-500 h-4" style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-2">Achievements</h2>
        <div className="grid grid-cols-2 gap-3">
          {achievements.map((a) => (
            <div key={a.id} className={`rounded-xl p-3 ${a.unlocked ? 'bg-amber-600' : 'bg-slate-900 opacity-50'}`}>
              <div className="font-medium">{a.name}</div>
              <div className="text-xs">{a.description}</div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-2">Quest Log</h2>
        <ul className="flex flex-col gap-2">
          {projects.map((p) => (
            <li key={p.projectDir} className="bg-slate-900 rounded-lg px-4 py-2 flex justify-between">
              <span>{p.projectDir}</span>
              <span className="text-xs uppercase text-slate-400">
                {p.status} · {p.sessionCount} sessions
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
