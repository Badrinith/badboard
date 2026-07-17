import { useEffect, useState } from 'react';
import './index.css';
import NavRail, { SCREENS } from './shell/NavRail';
import TopBar from './shell/TopBar';
import { MotionProvider } from './motion/MotionProvider';
import { useTheme } from './theme/useTheme';
import Overview from './screens/Overview';
import Projects from './screens/Projects';
import Board from './screens/Board';
import Skills from './screens/Skills';
import Settings from './screens/Settings';

const VIEWS = { overview: Overview, projects: Projects, board: Board, skills: Skills, settings: Settings };

export default function App() {
  const [active, setActive] = useState('overview');
  const [agent, setAgent] = useState('claude');
  const { toggle } = useTheme('dark');

  useEffect(() => {
    function onKey(e) {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
      const idx = Number(e.key);
      if (idx >= 1 && idx <= SCREENS.length) setActive(SCREENS[idx - 1].id);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const View = VIEWS[active];

  return (
    <MotionProvider>
      <div className="amb" />
      <div className="app">
        <NavRail active={active} onNavigate={setActive} />
        <div className="main">
          <TopBar agent={agent} onAgent={setAgent} windowPct={62} onToggleTheme={toggle} />
          <div className="canvas">
            <section className="screen active" key={active}>
              <View />
            </section>
          </div>
        </div>
      </div>
    </MotionProvider>
  );
}
