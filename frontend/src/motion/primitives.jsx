import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useMotionLevel } from './MotionProvider';

export function CountUp({ value, className }) {
  const { level } = useMotionLevel();
  const [display, setDisplay] = useState(level === 'off' ? value : 0);

  useEffect(() => {
    if (level === 'off') { setDisplay(value); return; }
    const duration = level === 'reduced' ? 250 : 800;
    const start = performance.now();
    let raf;
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      setDisplay(Math.round(value * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, level]);

  return <span className={className}>{display}</span>;
}

export function Reveal({ children, className }) {
  const { level } = useMotionLevel();
  if (level === 'off') return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: level === 'reduced' ? 0.15 : 0.4 }}
    >
      {children}
    </motion.div>
  );
}
