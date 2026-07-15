import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchBoard, saveBoardOverride } from '../api';
import { useMotionLevel } from '../motion/MotionProvider';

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
  const { level } = useMotionLevel();
  const animate = level !== 'off';

  useEffect(() => { fetchBoard().then(setBoard).catch(() => setBoard(null)); }, []);

  async function drop(column) {
    if (!dragId) return;
    try {
      const updated = await saveBoardOverride({ id: dragId, column });
      setBoard(updated);
    } catch {
      // leave the board as-is on failure
    } finally {
      setDragId(null);
    }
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
            {board.columns[col.key].map((card) => {
              const className = `cursor-grab bg-slate-800 rounded-lg p-3 border-l-4 ${SEV_COLOR[card.severity] || SEV_COLOR.none}`;
              const handleDragStart = (e) => {
                setDragId(card.id);
                e.dataTransfer.setData('text/plain', card.id);
                e.dataTransfer.effectAllowed = 'move';
              };
              const content = (
                <>
                  <div className="text-sm text-slate-100">
                    {card.collapsed ? `${card.title}` : card.title}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                    <span>{card.project}</span>
                    {card.dueDate && <span className="text-red-400">due {card.dueDate}</span>}
                    {card.collapsed && <span>{card.doneCount}/{card.itemCount} done</span>}
                  </div>
                </>
              );

              if (!animate) {
                return (
                  <div
                    key={card.id}
                    draggable
                    onDragStart={handleDragStart}
                    className={className}
                  >
                    {content}
                  </div>
                );
              }

              return (
                <motion.div
                  key={card.id}
                  layout
                  draggable
                  onDragStart={handleDragStart}
                  whileHover={{ scale: level === 'reduced' ? 1.01 : 1.02 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                  className={className}
                >
                  {content}
                </motion.div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
