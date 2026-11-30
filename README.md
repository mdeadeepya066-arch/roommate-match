# Roommate Match – Find a Room, Find Your Vibe!

A voice-first roommate and flat discovery prototype built for students and working professionals in India. Works immediately out of the box with browser-native Web Speech API, deterministic multilingual NLP parsing, `localStorage`, and optional **Google Sign-In + Firebase Firestore** cloud sync—with **zero paid APIs** required.

## Key Features

- **Continuous Voice-First Search (EN )**: Uses the browser Web Speech API with `continuous = true` and `interimResults = true` for **English (`en-IN`)**.Supports 20–30+ second utterances, pauses/resumes without dropping audio, live interim + final transcription, manual **Pause / Resume / Done / Cancel** controls, editable transcripts, and unlimited manual text search fallback.
- **15 Free Voice Searches Per Month**: Tracks 15 free voice searches per calendar month (auto-resets on the 1st of the month). Manual text searches and property filters are unlimited. Persisted in `localStorage` and optionally synced to Firebase Firestore when signed in with Google.
- **Deterministic Requirement Extraction**: Extracts **Location**, **Maximum Rent**, **Furnishing**, **Food Preference**, **Sleeping Habits**, **Work/Study Routine**, and **Lifestyle Preferences** from natural speech or text into an editable confirmation panel.
- **10 Demo Flat Listings & Compatibility Matching**: Realistic Hyderabad & Andhra Pradesh demo listings with property photos, rent, deposit, furnishing, available rooms, bookmarking, and compatibility scores with match reasons.
- **Demo Trust, Messaging & Safety**: Simulated ID/Work verification demo (never collects real Aadhaar numbers), request-to-connect workflow, interactive demo chat, simulated masked-call interface, and report/block controls.
- **Optional Firebase Auth & Firestore Sync**: Supports Google Sign-In via Firebase Authentication and private user-scoped Firestore persistence (`firestore.rules` + `firebase-blueprint.json`), while loading cleanly even without external API keys.

## Quick Start with Docker

```bash
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000) in Chrome or Edge (for Web Speech API microphone support).

## Local Development Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

To create a production build and run it locally:

```bash
npm run build
npm start
```

## Example Voice Queries to Try

- **English**: *"Find me a fully furnished flat in Gachibowli under 8000 rupees with vegetarian roommates who sleep early."*
- **English**: *"Update my profile by changing age , lifestyle preferences."*
