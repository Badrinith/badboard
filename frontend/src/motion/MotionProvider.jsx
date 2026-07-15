import { createContext, useContext, useState } from 'react';

const MotionCtx = createContext({ level: 'full', setLevel: () => {} });

export function MotionProvider({ children, initialLevel = 'full' }) {
  const [level, setLevel] = useState(initialLevel);
  return <MotionCtx.Provider value={{ level, setLevel }}>{children}</MotionCtx.Provider>;
}

export function useMotionLevel() {
  return useContext(MotionCtx);
}
