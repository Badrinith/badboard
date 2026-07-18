# BadBoard

A multi-agent dashboard for analyzing Claude, Codex, and Gemini API usage locally. Track token consumption, requests, costs, and performance metrics across different LLM providers in real-time.

## Features

- **Multi-Agent Support** — Switch between Claude, Codex, and Gemini agents with a unified dashboard interface
- **Real-Time Analytics** — Monitor token usage, request counts, latency, and cost estimates as they happen
- **Local-First Architecture** — Read logs directly from your machine; no cloud dependencies
- **Agent-Specific Insights** — Tailored metrics and performance breakdowns for each provider
  - **Claude** — Full tracking with request/response details, streaming metrics
  - **Codex** — Limited visibility into available completion events
  - **Gemini** — Detection and basic usage monitoring
- **Customizable Settings** — Configure log paths, refresh rates, cost multipliers, and agent preferences
- **Dark/Light Theme** — Responsive dashboard UI built with React + Vite

## Quick Start

### Prerequisites
- **Node.js** 18+ (LTS recommended)
- **npm** or **yarn**
- Log files from Claude, Codex, or Gemini CLI tools (stored in `~/.claude/` or `~/.codex/`)

### 1. Clone & Install

```bash
git clone https://github.com/yourusername/badboard.git
cd badboard
npm install
```

### 2. Configure Log Paths (Optional)

BadBoard auto-detects logs from:
- `~/.claude/` (Claude logs)
- `~/.codex/` (Codex logs)
- `~/.gemini/` (Gemini logs)

Custom paths can be set in `~/.claude-dashboard/config.json`:

```json
{
  "logPaths": {
    "claude": "/custom/path/to/claude/logs",
    "codex": "/custom/path/to/codex/logs",
    "gemini": "/custom/path/to/gemini/logs"
  },
  "refreshIntervalMs": 5000,
  "costMultiplier": 1.0
}
```

### 3. Start the Backend

```bash
npm run server
```

The Express backend starts on `http://localhost:3001` and begins monitoring configured log paths.

### 4. Start the Frontend

In a new terminal:

```bash
npm run dev
```

The Vite dev server launches on `http://localhost:4173`.

### 5. View the Dashboard

Open your browser to `http://localhost:4173` and select an agent from the **TopBar** to begin viewing usage metrics.

## Architecture

BadBoard follows a client-server architecture with independent frontend and backend services:

**Frontend (React + Vite):**
- Real-time dashboard with agent switcher
- Settings panel for configuration management
- Charts and analytics using Recharts
- Runs on `localhost:4173`

**Backend (Express.js):**
- File system log monitoring
- Agent-specific log parsers
- REST API for dashboard queries
- Cost calculation and aggregation
- Runs on `localhost:3001`

For a detailed technical overview, system design patterns, and internal data flow, see [TECHNICAL_STACK.md](./TECHNICAL_STACK.md).

## Project Structure

```
badboard/
├── frontend/                     # React + Vite application
│   ├── src/
│   │   ├── shell/               # Main layout components
│   │   ├── screens/             # Page-level components
│   │   ├── styles/              # CSS variables and theme
│   │   ├── api.js               # Fetch helpers
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── vite.config.js
│   └── package.json
├── server/                       # Express.js backend
│   ├── agents/                  # Agent adapters
│   │   ├── claude.js
│   │   ├── codex.js
│   │   ├── gemini.js
│   │   └── registry.js
│   ├── routes/                  # API endpoints
│   │   ├── agents.js
│   │   ├── api.js
│   │   ├── config.js
│   │   └── board.js
│   ├── parsers/                 # Log parsing logic
│   ├── state/                   # Config and persistence
│   ├── index.js
│   └── package.json
├── TECHNICAL_STACK.md
├── README.md
├── LICENSE
└── package.json
```

## Installation for Development

### Clone the Repository

```bash
git clone https://github.com/yourusername/badboard.git
cd badboard
```

### Install Dependencies

```bash
npm install
```

### Environment Setup

Create `~/.claude-dashboard/config.json` (optional; BadBoard uses sensible defaults):

```json
{
  "agent": "claude",
  "theme": "dark",
  "accent": "#F5B33F",
  "motion": "full",
  "features": {
    "insights": true,
    "projects": true,
    "board": true,
    "skills": true
  }
}
```

## Running

### Development Mode

**Terminal 1 (Backend):**
```bash
npm run server
```

**Terminal 2 (Frontend):**
```bash
npm run dev
```

Access the dashboard at `http://localhost:4173`.

### Production Build

```bash
npm run build
npm run start
```

Dashboard runs on `http://localhost:4173` with backend on `http://localhost:3001`.

## Testing

### Server Tests (Jest)

```bash
npm run test:server
```

### Frontend Tests (Vitest)

```bash
npm run test:frontend
```

### Run All Tests

```bash
npm run test
```

## Contributing

Contributions are welcome! Whether you're adding a new agent, improving the UI, or fixing bugs, please follow these guidelines.

### Adding a New Agent

1. **Create an agent adapter** in `server/agents/newagent.js`:

```javascript
const newagent = {
  id: 'newagent',
  label: 'New Agent',
  tint: '#HEXCOLOR',
  detect() { /* return true if agent logs exist */ },
  async parseSessions() { /* return array of session objects */ },
  capabilities: { sessions: true, tokens: true, skills: false, projects: false }
};
module.exports = newagent;
```

2. **Register in** `server/agents/registry.js`:

```javascript
const ADAPTERS = [claude, codex, gemini, newagent];
```

3. **Test thoroughly**:
```bash
npm run test
```

### Extending the Dashboard

1. **Add new screens** in `frontend/src/screens/`
2. **Create API endpoints** in `server/routes/`
3. **Update the schema** in `server/agents/registry.js` if adding capabilities
4. **Test with Vitest**

### Code Style

- Write tests for new features
- Follow the existing directory structure
- Use CSS variables (not hardcoded colors)
- Commit messages should describe *why*, not what

### Pull Request Process

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Commit changes with clear, descriptive messages
4. Push to your fork
5. Open a PR with a description of changes
6. Address review feedback

## Configuration

BadBoard reads configuration from `~/.claude-dashboard/config.json`. Supported keys:

| Key | Type | Default | Description |
|-----|------|---------|-------------|
| `agent` | string | `claude` | Active agent (`claude`, `codex`, `gemini`) |
| `theme` | string | `dark` | `auto`, `light`, or `dark` |
| `accent` | string | `#F5B33F` | Highlight color (hex) |
| `motion` | string | `full` | `full`, `reduced`, or `off` |
| `features` | object | `{}` | Per-screen visibility toggles |

## Troubleshooting

### Dashboard Shows No Data

1. **Verify log paths**: Check that logs exist at expected paths
   ```bash
   ls ~/.claude/
   ```
2. **Check browser console**: Look for fetch errors
3. **Restart services**: Stop and restart both server and frontend
4. **Check server logs**: Review terminal output for parsing errors

### Port Already in Use

```bash
# Change port for server
PORT=3002 npm run server

# Change port for frontend (see vite.config.js)
```

### Build Fails

```bash
# Clear caches
rm -rf node_modules frontend/node_modules server/node_modules
rm -rf frontend/dist server/dist
npm install
npm run build
```

## License

BadBoard is licensed under the [MIT License](./LICENSE). See LICENSE file for full text.

## Support

- **Issues**: [GitHub Issues](https://github.com/yourusername/badboard/issues)
- **Documentation**: See [TECHNICAL_STACK.md](./TECHNICAL_STACK.md) for detailed architecture

---

**Happy dashboarding!** 🚀
