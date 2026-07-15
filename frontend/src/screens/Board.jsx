import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchBoard, saveBoardOverride } from '../api';

const COLUMNS = [
  { key: 'backlog', label: 'Backlog' },
  { key: 'next', label: 'Next Up' },
  { key: 'inprogress', label: 'In Progress' },
  { key: 'done', label: 'Done' },
];

const SEV_COLOR = {
  blocker: 'border-l-red-500',
  high: 'border-l-amber-500',
  medium: 'border-l-yellow-500',
  low: 'border-l-green-500',
  none: 'border-l-indigo-500',
};

export default function Board() {
  const [board, setBoard] = useState(null);
  const [dragId, setDragId] = useState(null);

  useEffect(() => { fetchBoard().then(setBoard).catch(() => setBoard(null)); }, []);

  async function drop(column) {
    if (!dragId) return;
    const updated = await saveBoardOverride({ id: dragId, column });
    setBoard(updated);
    setDragId(null);
  }

  if (!board) return <p className="text-slate-400">Loading your board…</p>;
  if (board.enabled === false) return <p className="text-slate-400">Board is turned off in Settings.</p>;

  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
      {COLUMNS.map((col) => (
        <div
          key={col.key}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => drop(col.key)}
          className="bg-slate-900/60 rounded-xl p-3 min-h-[200px]"
        >
          <h3 className="text-xs uppercase tracking-wide text-slate-400 mb-3 flex justify-between">
            <span>{col.label}</span>
            <span className="text-slate-600">{board.counts[col.key]}</span>
          </h3>
          <div className="flex flex-col gap-2">
            {board.columns[col.key].map((card) => (
              <motion.div
                key={card.id}
                layout
                draggable
                onDragStart={() => setDragId(card.id)}
                whileHover={{ scale: 1.02 }}
                className={`cursor-grab bg-slate-800 rounded-lg p-3 border-l-4 ${SEV_COLOR[card.severity] || SEV_COLOR.none}`}
              >
                <div className="text-sm text-slate-100">
                  {card.collapsed ? `${card.title}` : card.title}
                </div>
                <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                  <span>{card.project}</span>
                  {card.dueDate && <span className="text-red-400">due {card.dueDate}</span>}
                  {card.collapsed && <span>{card.doneCount}/{card.itemCount} done</span>}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
