# Module 3: Threads

An interactive, multi-user thought forest installation.

Visitors use a phone as a controller to move through the forest, reveal thoughts, and add replies. The shared display visualises thoughts as connected nodes that respond to nearby controller cursors.

## Features

- Shared animated forest display
- Phone-based controller with touch trackpad
- Create new root thoughts
- Select existing thoughts and add replies
- Full selected thought text shown on the phone
- Real-time updates through Socket.IO
- Persistent forest data

## Technology

- JavaScript
- Node.js
- Socket.IO
- PixiJS

## Run locally

Install dependencies:

```bash
pnpm install
```

Start the application:

```bash
pnpm dev
```

Then open:

- **Display:** `http://localhost:PORT`
- **Controller:** `http://localhost:PORT/controller`

Replace `PORT` with the port configured by the application.

## How to use

1. Open the display page on the shared screen.
2. Open the controller page on a phone.
3. Read and accept the notice.
4. Use the touch area to move the controller cursor.
5. Move near a thought on the display to select it.
6. Choose **Reply to selected thought** to respond, or **Start a new thought** to create a root thought.

## Data

Thoughts and replies are stored persistently by the server.

Do not commit real participant data, credentials, or other sensitive content to the repository.

## Status

Working MVP featuring the main functionality:

- multi-user controller connection
- interactive node selection
- root thoughts and replies
- real-time display updates
- persisted forest state
