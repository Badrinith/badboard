import { useEffect, useState } from 'react';
import './index.css';
import NavRail, { SCREENS } from './shell/NavRail';
import TopBar from './shell/TopBar';
import ErrorBoundary from './shell/ErrorBoundary';
import { MotionProvider, useMotionLevel } from './motion/MotionProvider';
import { useTheme } from './theme/useTheme';
import { fetchConfig, saveConfig, fetchAgents, fetchOpenAIUsage } from './api';
import Overview from './screens/Overview';
import Projects from './screens/Projects';
import Board from './screens/Board';
import Skills from './screens/Skills';
import Settings from './screens/Settings';

const VIEWS = { overview: Overview, projects: Projects, board: Board, skills: Skills, settings: Settings };
// Screen visibility maps onto feature keys. Overview is gated by the
// pre-existing `insights` key; Settings has no key — it can never be hidden.
const FEATURE_FOR_SCREEN = { overview: 'insights', projects: 'projects', board: 'board', skills: 'skills' };
const DEFAULT_ACCENT = '#F5B33F';

function applyAccent(accent) {
  const root = document.documentElement;
  // Only pin --amber when the user picked a non-default accent; otherwise the
  // light theme's own --amber override must keep working.
  if (!accent || accent === DEFAULT_ACCENT) root.style.removeProperty('--amber');
  else root.style.setProperty('--amber', accent);
}

function AppShell() {
  // Land on Board — it renders instantly with real data and needs no config.
  const [active, setActive] = useState('board');
  const [agent, setAgent] = useState('claude');
  const [config, setConfig] = useState(null);
  const [agents, setAgents] = useState([]);
  const [openaiUsage, setOpenaiUsage] = useState(null);
  const { mode, setMode, toggle } = useTheme('dark');
  const { setLevel } = useMotionLevel();

  // Poll the agents endpoint so the usage gauge tracks the live provider window
  // (e.g. real OpenAI usage for Codex) and refreshes as sessions accrue.
  useEffect(() => {
    let alive = true;
    const load = () => fetchAgents().then((a) => { if (alive) setAgents(a); }).catch(() => {});
    load();
    const timer = setInterval(load, 60000);
    return () => { alive = false; clearInterval(timer); };
  }, []);

  // When Codex is the active agent, pull real OpenAI account spend (Costs API).
  // Only fetch for Codex so we never hit OpenAI while viewing Claude/Gemini.
  useEffect(() => {
    if (agent !== 'codex') { setOpenaiUsage(null); return undefined; }
    let alive = true;
    const load = () => fetchOpenAIUsage().then((u) => { if (alive) setOpenaiUsage(u); }).catch(() => {});
    load();
    const timer = setInterval(load, 300000);
    return () => { alive = false; clearInterval(timer); };
  }, [agent]);

  const activeAgent = agents.find((a) => a.id === agent);
  const usage = activeAgent && activeAgent.usage;

  function applyConfig(cfg) {
    setConfig(cfg);
    if (cfg.motion) setLevel(cfg.motion);
    applyAccent(cfg.accent);
    setAgent(cfg.agent || 'claude');
  }

  useEffect(() => { fetchConfig().then(applyConfig).catch(() => setConfig(null)); }, []);

  const features = (config && config.features) || {};
  const isEnabled = (id) => {
    const key = FEATURE_FOR_SCREEN[id];
    return !key || features[key] !== false;
  };
  const enabled = Object.fromEntries(SCREENS.map((s) => [s.id, isEnabled(s.id)]));

  // If the active screen gets hidden (via a Settings toggle or saved config),
  // fall back to the first screen that is still visible.
  useEffect(() => {
    if (!isEnabled(active)) {
      const first = SCREENS.find((s) => isEnabled(s.id));
      if (first) setActive(first.id);
    }
  }, [config, active]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onKey(e) {
      if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
      const idx = Number(e.key);
      const target = SCREENS[idx - 1];
      if (target && isEnabled(target.id)) setActive(target.id);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [config]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSaveConfig(patch) {
    try {
      applyConfig(await saveConfig(patch));
    } catch (e) {
      /* keep current config on failure */
    }
  }

  const View = VIEWS[active];

  return (
    <>
      <div className="amb" />
      <div className="app">
        <NavRail active={active} onNavigate={setActive} enabled={enabled} />
        <div className="main">
          <TopBar
            agent={agent}
            onAgent={(id) => handleSaveConfig({ agent: id })}
            usage={usage}
            openaiUsage={openaiUsage}
            onToggleTheme={toggle}
          />
          <div className="canvas">
            {/* Screens remount on agent switch so they refetch agent-scoped
                data. Overview is the exception: its hero owns a long-running
                canvas animation that must recolour in place, so it is keyed by
                screen only and refetches off the `agent` prop instead. */}
            <section className="screen active" key={active === 'overview' ? active : `${active}-${agent}`}>
              <ErrorBoundary>
                <View
                  config={config}
                  onSaveConfig={handleSaveConfig}
                  themeMode={mode}
                  onThemeMode={setMode}
                  agent={agent}
                  usage={usage}
                  openaiUsage={openaiUsage}
                />
              </ErrorBoundary>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

export default function App() {
  return (
    <MotionProvider>
      <AppShell />
    </MotionProvider>
  );
}
