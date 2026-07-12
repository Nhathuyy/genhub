# ChatGPT Image Studio

A Windows desktop application for managing AI image generation workflows using ChatGPT.

## Features

- **Project Management**: Organize your image generation projects
- **Task Board**: Kanban-style task management with status tracking
- **Input Studio**: Create tasks with reference images and prompts
- **Queue Runner**: Control image generation queue with multiple modes
- **Gallery**: Browse and manage generated images
- **XLSX Import/Export**: Bulk import tasks from Excel spreadsheets

## Tech Stack

- **Desktop**: Electron
- **Frontend**: React, TypeScript, Vite
- **Styling**: TailwindCSS with custom pastel theme
- **Database**: SQLite via Prisma
- **Automation**: Playwright for browser control

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- Playwright browser (for runner functionality)

### Installation

```bash
# Install dependencies
npm install

# Install Playwright Chromium
npx playwright install chromium

# Initialize database
npm run db:push
```

### Development

```bash
# Start development server
npm run dev
```

### Build

```bash
# Build for Windows
npm run build:win

# Package as Windows executable
npm run package:win
```

## Project Structure

```
chatgpt-image-studio/
├── src/
│   ├── main/           # Electron main process
│   │   ├── main.ts     # Entry point
│   │   ├── preload.ts  # Context bridge
│   │   ├── ipc/        # IPC handlers
│   │   ├── services/   # Business logic
│   │   └── utils/      # Utilities
│   └── renderer/       # React frontend
│       ├── pages/      # Page components
│       ├── components/ # UI components
│       └── lib/        # Utilities
├── prisma/             # Database schema
├── storage/            # Local storage
│   ├── browser-profile/
│   ├── uploads/
│   ├── outputs/
│   └── temp-downloads/
└── templates/          # XLSX templates
```

## Run Modes

1. **Manual Assist**: Open ChatGPT manually, copy prompts, control everything
2. **Semi Auto**: Auto-fill prompts, wait for user confirmation
3. **Supervised Auto**: Auto-fill, send, monitor for results, auto-download

## Data Storage

All data is stored locally:
- SQLite database for metadata
- Local folders for uploads and outputs
- Playwright browser profile for automation

## Security

- Context isolation enabled
- Node integration disabled
- All file operations go through safe IPC handlers
- No cloud dependencies

## License

MIT
