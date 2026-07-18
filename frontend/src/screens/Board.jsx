import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { fetchBoard, saveBoardOverride } from '../api';
import { useMotionLevel } from '../motion/MotionProvider';

const COLUMNS = [
  { key: 'backlog', label: 'Backlog', k: 'k1' },
  { key: 'next', label: 'Next Up', k: 'k2' },
  { key: 'inprogress', label: 'In Progress', k: 'k3' },
  { key: 'done', label: 'Shipped', k: 'k4' },
];

export default function Board() {
  const [board, setBoard] = useState(null);
  const [dragId, setDragId] = useState(null);
  const { level } = useMotionLevel();
  const animate = level !== 'off';

  useEffect(() => {
    fetchBoard().then(setBoard).catch(() => setBoard(null));
  }, []);

  async function drop(column) {
    if (!dragId) return;
    try {
      const updated = await saveBoardOverride({ id: dragId, column });
      setBoard(updated);
    } catch (e) {
      /* keep the board as-is on failure */
    } finally {
      setDragId(null);
    }
  }

  function handleDragStart(e, card) {
    e.dataTransfer.setData('text/plain', card.id);
    e.dataTransfer.effectAllowed = 'move';
    setDragId(card.id);
  }

  const head = (
    <div className="scrhead">
      <div>
        <div className="eyebrow">Flow</div>
        <h1>Board</h1>
        <p>Ideas, prep and work in flight — pulled from your notes, plans and TODOs.</p>
      </div>
    </div>
  );

  if (!board) return <>{head}<p className="mut">Loading your board…</p></>;
  if (board.enabled === false) return <>{head}<p className="mut">Board is turned off in Settings.</p></>;

  const counts = board?.counts || {};
  const columns = board?.columns || {};
  const isEmpty = COLUMNS.every((col) => (counts[col.key] || 0) === 0);

  return (
    <>
      {head}
      {isEmpty && <p className="mut">No ideas in flight — create one from your notes or plans.</p>}
      <div className="board">
        {COLUMNS.map((col) => (
          <div
            key={col.key}
            className={`col ${col.k}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drop(col.key)}
          >
            <div className="colh">
              <span>{col.label}</span>
              <span className="n num">{counts[col.key] || 0}</span>
            </div>
            {(columns[col.key] || []).map((card) =>
              animate ? (
                <motion.div
                  key={card.id}
                  layout
                  draggable
                  onDragStart={(e) => handleDragStart(e, card)}
                  whileHover={{ scale: level === 'reduced' ? 1.005 : 1.01 }}
                  className="kc"
                >
                  <div className="t" title={card.title}>{card.title}</div>
                  <div className="m">
                    <span>{card.project}</span>
                    {card.dueDate && <span className="due">due {card.dueDate}</span>}
                    {card.collapsed && <span>{card.doneCount}/{card.itemCount} done</span>}
                  </div>
                </motion.div>
              ) : (
                <div key={card.id} draggable onDragStart={(e) => handleDragStart(e, card)} className="kc">
                  <div className="t" title={card.title}>{card.title}</div>
                  <div className="m">
                    <span>{card.project}</span>
                    {card.dueDate && <span className="due">due {card.dueDate}</span>}
                    {card.collapsed && <span>{card.doneCount}/{card.itemCount} done</span>}
                  </div>
                </div>
              )
            )}
          </div>
        ))}
      </div>
    </>
  );
}
