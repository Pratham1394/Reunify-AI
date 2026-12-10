# Reunify AI — Explainable AI-Powered Lost & Found Platform

Reunify AI is a full-stack Lost & Found recovery platform built with **React, TypeScript, Vite, Tailwind CSS, Node.js/Express, and SQLite**.

## Key Features
- **Dashboard**: Live statistics, recent reports, top potential matches, agent activity feed, and a **One-Click Demo** button.
- **Report Lost & Report Found**: Image upload (JPEG/PNG/WebP, max 5 MB), category, description, timestamp, location, and **Private Distinguishing Attributes** (hashed server-side, never exposed publicly).
- **Explainable Matching Engine**: Weighted scoring across Description (`35%`), Vision (`25%`), Location (`20%`), and Time Proximity (`20%`) with human-readable factor breakdowns.
  - **Vision Modes**: Uses `GEMINI_API_KEY` on the backend if configured; otherwise clearly falls back to local **Perceptual Hash (dHash) + RGB Color Histogram** comparison.
- **8-Agent Workflow**: Intake Agent, Vision Agent, Description Agent, Context Agent, Match Orchestrator, Ownership Verification Agent, Notification Agent, and Recovery Agent — all persisted in SQLite (`agent_runs`).
- **Private Ownership Verification & Admin Review**: Exact matches auto-verify; partial/uncertain claims route to the **Admin Panel** for human supervisor approval (max 3 attempts).
- **Supervised Recovery & Atomic Closure**: Pickup scheduling, unique handoff code (`RF-XXXXXX`), and dual confirmation that atomically closes the recovery case, match, and both lost/found items.

## Quick Start

```bash
# 1. Install dependencies
npm run install:all

# 2. Seed realistic sample data & images
npm run seed

# 3. Start backend (port 3001) and frontend (port 5173)
npm run dev
```

Open `http://localhost:5173` in your browser.

### Optional Backend Vision API
Create `server/.env` (never commit `.env`):
```env
GEMINI_API_KEY=your_key_here
```

## Running Tests & Production Build

```bash
npm test
npm run build
```
