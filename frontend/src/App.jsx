import { useState } from 'react';
import './index.css';
import Home from './screens/Home';
import Wrapped from './screens/Wrapped';
import Character from './screens/Character';
import Collection from './screens/Collection';
import Board from './screens/Board';
import { MotionProvider } from './motion/MotionProvider';

const SCREENS = {
  home: { label: 'Home', component: Home },
  board: { label: 'Board', component: Board },
  wrapped: { label: 'Wrapped', component: Wrapped },
  character: { label: 'Character', component: Character },
  collection: { label: 'Collection', component: Collection },
};

export default function App() {
  const [active, setActive] = useState('home');
  const ActiveScreen = SCREENS[active].component;

  return (
    <MotionProvider>
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <nav className="flex gap-2 p-4 border-b border-slate-800">
          {Object.entries(SCREENS).map(([key, { label }]) => (
            <button
              key={key}
              onClick={() => setActive(key)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition ${
                active === key ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
        <main className="p-6">
          <ActiveScreen />
        </main>
      </div>
    </MotionProvider>
  );
}
