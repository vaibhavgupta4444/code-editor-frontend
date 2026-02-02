# Collaborative Code Editor

A real-time collaborative TypeScript code editor using Socket.IO.

## Features
- Multiple users can join and code together in real-time
- Code changes are synced across all connected users
- Built with React, Monaco Editor, and Socket.IO

## Setup

### Backend
```bash
cd backend
npm install
node server.js
```
The server runs on `http://localhost:3001`

### Frontend
```bash
cd frontend
npm install
npm run dev
```
The frontend runs on `http://localhost:5173`

## Usage
1. Start the backend server
2. Start the frontend
3. Open multiple browser tabs/windows at `http://localhost:5173`
4. Type code in one window and see it appear in all others in real-time!

## How It Works
- Users connect to Socket.IO server when they open the editor
- Code changes are emitted to the server via `code-change` event
- Server broadcasts changes to all other connected users via `code-update` event
- Each user's editor updates automatically with the latest code
