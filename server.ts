import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const isVercel = Boolean(process.env.VERCEL);

const LANGUAGE_HINTS: Record<string, string> = {
  'en-IN': 'Indian English',
};

export const app = express();
app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'Roommate Match',
      mode: isProduction ? 'production' : 'development',
      geminiTranscribeConfigured: Boolean(process.env.GEMINI_API_KEY),
      aiChatConfigured: Boolean(process.env.GEMINI_API_KEY),
      mapsGroundingConfigured: Boolean(process.env.GEMINI_API_KEY),
      googleMapsConfigured: Boolean(
        process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY
      ),
    });
  });

  app.get('/api/maps-config', (_req, res) => {
    const apiKey =
      process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '';
    res.json({ apiKey });
  });

  app.post('/api/maps-grounding', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'Google Maps Grounding via Gemini is unavailable because GEMINI_API_KEY is not configured.',
      });
      return;
    }

    const { query, latitude, longitude, locationLabel } = req.body as {
      query?: string;
      latitude?: number;
      longitude?: number;
      locationLabel?: string;
    };

    if (!query || typeof query !== 'string' || !query.trim()) {
      res.status(400).json({ error: 'Please provide a neighborhood question.' });
      return;
    }

    const cleanQuery = query.trim().slice(0, 300);
    const hasCoords =
      typeof latitude === 'number' &&
      Number.isFinite(latitude) &&
      typeof longitude === 'number' &&
      Number.isFinite(longitude);

    const prompt = locationLabel
      ? `Near ${locationLabel}, answer this flat-seeker question concisely with helpful bullet points: ${cleanQuery}`
      : cleanQuery;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          tools: [{ googleMaps: {} }],
          ...(hasCoords
            ? {
                toolConfig: {
                  retrievalConfig: {
                    latLng: {
                      latitude: latitude as number,
                      longitude: longitude as number,
                    },
                  },
                },
              }
            : {}),
        },
      });

      const answer = (response.text ?? '').trim();
      const rawChunks =
        (response.candidates?.[0]?.groundingMetadata?.groundingChunks as Array<{
          maps?: {
            uri?: string;
            title?: string;
            placeId?: string;
            placeAnswerSources?: {
              reviewSnippets?: Array<{
                review?: string;
                text?: string;
                googleMapsUri?: string;
                uri?: string;
                authorAttribution?: { displayName?: string };
              }>;
            };
          };
        }>) || [];

      const seenUris = new Set<string>();
      const places = rawChunks
        .map((chunk) => chunk.maps)
        .filter((m): m is NonNullable<typeof m> => Boolean(m && (m.uri || m.title)))
        .filter((m) => {
          const key = m.uri || m.title || '';
          if (!key || seenUris.has(key)) return false;
          seenUris.add(key);
          return true;
        })
        .map((m) => {
          const snippets = Array.isArray(m.placeAnswerSources?.reviewSnippets)
            ? m.placeAnswerSources.reviewSnippets
                .map((s) => ({
                  text: (s.review || s.text || '').trim(),
                  uri: s.googleMapsUri || s.uri,
                  author: s.authorAttribution?.displayName,
                }))
                .filter((s) => Boolean(s.text))
            : [];
          return {
            title: m.title || 'Google Maps Place',
            uri:
              m.uri ||
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(m.title || '')}`,
            placeId: m.placeId,
            reviewSnippets: snippets,
          };
        });

      res.json({ answer, places });
    } catch (error) {
      const rawMessage =
        error instanceof Error ? error.message : 'Failed to fetch Maps Grounding data.';
      const isQuota =
        rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429');
      let cleanMessage = rawMessage;
      try {
        const parsed = JSON.parse(rawMessage) as { error?: { message?: string } };
        if (parsed?.error?.message) {
          cleanMessage = parsed.error.message;
        }
      } catch {
        // Keep rawMessage when not JSON
      }
      if (isQuota) {
        cleanMessage =
          'Neighborhood Maps Grounding quota limit reached right now. Please try again shortly or check your plan limits.';
      }
      console.error('Maps Grounding error:', rawMessage);
      res.status(isQuota ? 429 : 502).json({
        error: cleanMessage,
        status: isQuota ? 'RESOURCE_EXHAUSTED' : 'UPSTREAM_ERROR',
      });
    }
  });

  app.post('/api/transcribe', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'Audio transcription via Gemini is unavailable because GEMINI_API_KEY is not configured. Use Live Speech (Web Speech API) or manual text search.',
      });
      return;
    }

    const { audioBase64, mimeType, language } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      language?: string;
    };

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      res.status(400).json({ error: 'Missing recorded audio payload.' });
      return;
    }

    const rawMime = typeof mimeType === 'string' && mimeType ? mimeType : 'audio/webm';
    const cleanMimeType = rawMime.split(';')[0].trim() || 'audio/webm';
    const languageHint = 'English (Indian English)';

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const audioPart = {
        inlineData: {
          mimeType: cleanMimeType,
          data: audioBase64,
        },
      };

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            audioPart,
            {
              text: `Transcribe this spoken flat and roommate search request accurately in ${languageHint}. Return only the spoken English transcript text.`,
            },
          ],
        },
      });

      const transcript = (response.text ?? '').trim();
      res.json({ transcript });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Failed to transcribe audio with Gemini.';
      console.error('Transcription error:', message);
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/chat', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(200).json({ fallback: true });
      return;
    }

    const { message, language, listing, userProfile, history } = req.body as {
      message?: string;
      language?: string;
      listing?: Record<string, unknown> | null;
      userProfile?: Record<string, unknown> | null;
      history?: Array<{ sender?: string; text?: string; timestamp?: string }>;
    };

    if (!message || typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const cleanMessage = message.trim().slice(0, 600);
    const targetLanguage = LANGUAGE_HINTS['en-IN'];
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-12)
          .filter((m) => m && typeof m.text === 'string')
          .map((m) => `${m.sender === 'user' ? 'Seeker' : 'Roommate'}: ${String(m.text).slice(0, 400)}`)
          .join('\n')
      : '';

    const systemInstruction = [
      'You are replying in an in-app roommate chat on Roommate Match in India.',
      'Speak naturally as the lead roommate of the selected flat listed below.',
      `ALWAYS respond in ${targetLanguage} ONLY. Never generate Telugu, Hindi, or any non-English response under any circumstances.`,
      'STRICT GROUNDING & HONESTY RULES:',
      '1. Base every answer strictly on the provided flat listing, roommate profile, seeker profile, and conversation history.',
      '2. NEVER repeat generic boilerplate; directly answer the exact question asked and remember follow-up context from previous messages.',
      '3. If asked about rent reduction/negotiation, state the actual listed rent and deposit and explain that landlord approval is required—NEVER claim the landlord agreed unless already confirmed in history.',
      '4. If asked about electricity bills or unmentioned utility costs, honestly state that exact monthly bills vary by usage and need confirmation with the flatmates/landlord rather than inventing numbers.',
      '5. If asked to visit tomorrow/weekend, respond warmly and offer to coordinate timing or a Masked Call—NEVER pretend a booking or visit slot is confirmed.',
      '6. Keep replies concise (1 to 3 short sentences) so they sound natural when read aloud.',
    ].join('\n');

    const prompt = [
      `Selected Flat & Roommates JSON:\n${JSON.stringify(listing ?? {}, null, 0).slice(0, 3500)}`,
      `Seeker Profile JSON:\n${JSON.stringify(userProfile ?? {}, null, 0).slice(0, 1200)}`,
      safeHistory ? `Conversation History:\n${safeHistory}` : 'Conversation History: (new conversation)',
      `Latest Seeker Message: ${cleanMessage}`,
    ].join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text ?? '').trim();
      if (!reply) {
        res.status(200).json({ fallback: true });
        return;
      }
      res.json({ reply, source: 'gemini' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Chat generation failed';
      console.warn('Gemini /api/chat fallback triggered:', msg);
      res.status(200).json({ fallback: true });
    }
  });

  app.post('/api/assistant', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(200).json({ fallback: true });
      return;
    }

    const { text, language, context } = req.body as {
      text?: string;
      language?: string;
      context?: Record<string, unknown>;
    };

    if (!text || typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ error: 'Voice utterance text is required.' });
      return;
    }

    const cleanText = text.trim().slice(0, 500);
    const targetLanguage = LANGUAGE_HINTS['en-IN'];

    const systemInstruction = [
      'You are the global two-way voice assistant for Roommate Match in India.',
      `ALWAYS respond in ${targetLanguage} ONLY. Never generate Telugu, Hindi, or any non-English text under any circumstances.`,
      'GEOGRAPHY RESTRICTION: Roommate Match ONLY supports locations in two states: Andhra Pradesh and Telangana.',
      '- Andhra Pradesh cities & localities: Visakhapatnam (MVP Colony, Madhurawada, Gajuwaka, Rushikonda, Seethammadhara, Dwaraka Nagar, NAD Junction); Vijayawada (Benz Circle, Moghalrajpuram, Governorpet, Poranki, Kanuru, Patamata); Guntur (Brodipet, Arundelpet, Lakshmipuram); Tirupati (Tiruchanur, Renigunta Road, Alipiri, SV University area); Kakinada (Sarpavaram, Ramanayyapeta, Jagannaickpur); Rajahmundry (Danavaipeta, Morampudi, Bommuru).',
      '- Telangana cities & localities: Hyderabad (Gachibowli, Madhapur, Kondapur, Kukatpally, Miyapur, Hitech City, Manikonda, Nallagandla, Ameerpet, Begumpet, Dilsukhnagar, LB Nagar, Mehdipatnam, Secunderabad, Uppal); Warangal (Hanamkonda, Kazipet, Subedari, Naimnagar); Karimnagar (Mukarampura, Kothirampur, Jyothinagar); Nizamabad (Vinayak Nagar, Khaleelwadi, Bodhan Road); Khammam (Wyra Road, Mamillaguda, NSP Colony).',
      'If a user asks for a city or state outside Andhra Pradesh and Telangana (e.g., Bengaluru, Chennai, Pune, Mumbai, Delhi), set action.type="none" and politely explain that Roommate Match currently supports only Andhra Pradesh and Telangana and ask them to pick a supported city or locality.',
      'Understand the user utterance and current UI context, then return structured JSON with spokenReply, action, requiresConfirmation, and confirmationSummary.',
      'Available action.type values:',
      '- "navigate": set action.tab to "discover" | "messages" | "profile" | "plans"',
      '- "apply_filters": ONLY when searching/filtering flats on Discover. Set state ("Andhra Pradesh"|"Telangana"|null), city (supported city or null), location (supported locality or null), maxBudget (number or null), furnishing ("Fully Furnished"|"Semi-Furnished"|"Unfurnished"|"All"|null), foodPreference ("Vegetarian"|"Eggetarian"|"Non-Vegetarian"|"Flexible"|"All"|null), sleepingHabit ("Early Sleeper"|"Night Owl"|"Flexible"|"All"|null), minAvailableRooms (number or null)',
      '- "clear_filters": clears all filters on Discover',
      '- "sort_listings": set action.sortBy to "compatibility" | "rent-asc" | "rent-desc"',
      '- "toggle_view_mode": set action.viewMode to "grid" | "map"',
      '- "read_latest_message": reads latest message from context.latestMessage',
      '- "send_message": set action.listingId and action.messageText. ALWAYS set requiresConfirmation=true!',
      '- "update_profile": whenever the user provides personal profile details (e.g. name, age, state, city, preferred area/locality, role, college/company, food preference, sleeping habit, work routine, lifestyle preferences, bio/introduction, or monthly budget) OR asks to update/change profile fields. Populate ONLY explicitly mentioned supported fields in action.profilePatch (never invent unspecified fields; only allow cities/localities in Andhra Pradesh or Telangana). Map: role to "Student"|"Working Professional"; foodPreference to "Vegetarian"|"Eggetarian"|"Non-Vegetarian"|"Flexible"; sleepingHabit to "Early Sleeper"|"Night Owl"|"Flexible"; workRoutine to "9-to-6 Office"|"Hybrid / Tech"|"Work From Home"|"College Lectures"|"Rotational Shift"; lifestyleTags to matching tags like ["Early Riser","Smoke-Free","Tidy Common Areas","Quiet Study Hours","Fitness Routine","WFH Friendly","Weekend Social","Pure Veg Kitchen","Flexible"]. ALWAYS set requiresConfirmation=true and summarize extracted fields in spokenReply while asking to confirm saving.',
      '- "save_profile": when user explicitly says to save their profile without new changes. ALWAYS set requiresConfirmation=true!',
      '- "none": when answering a question directly from context, declining unsupported locations outside AP/Telangana, OR when a request like "Update my introduction" lacks details and you need to ask a short clarification question.',
      'CRITICAL RULES: Never invent user details or listing facts not stated by the user or context. If a user introduces themselves or updates their profile (even mentioning food, sleep, city, or budget), ALWAYS use "update_profile", NEVER "apply_filters". Keep spokenReply clear and natural (1-3 sentences) for text-to-speech.',
    ].join('\n');

    const prompt = `Current App Context JSON:\n${JSON.stringify(context ?? {}, null, 0).slice(0, 4500)}\n\nUser Spoken Command/Question: ${cleanText}`;

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              spokenReply: { type: Type.STRING },
              requiresConfirmation: { type: Type.BOOLEAN },
              confirmationSummary: { type: Type.STRING },
              action: {
                type: Type.OBJECT,
                properties: {
                  type: { type: Type.STRING },
                  tab: { type: Type.STRING },
                  viewMode: { type: Type.STRING },
                  listingId: { type: Type.STRING },
                  state: { type: Type.STRING },
                  city: { type: Type.STRING },
                  location: { type: Type.STRING },
                  maxBudget: { type: Type.NUMBER },
                  furnishing: { type: Type.STRING },
                  foodPreference: { type: Type.STRING },
                  sleepingHabit: { type: Type.STRING },
                  minAvailableRooms: { type: Type.NUMBER },
                  sortBy: { type: Type.STRING },
                  messageText: { type: Type.STRING },
                  profilePatch: {
                    type: Type.OBJECT,
                    properties: {
                      name: { type: Type.STRING },
                      age: { type: Type.NUMBER },
                      city: { type: Type.STRING },
                      preferredLocation: { type: Type.STRING },
                      role: { type: Type.STRING },
                      organization: { type: Type.STRING },
                      foodPreference: { type: Type.STRING },
                      sleepingHabit: { type: Type.STRING },
                      workRoutine: { type: Type.STRING },
                      lifestyleTags: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      bio: { type: Type.STRING },
                      maxBudget: { type: Type.NUMBER },
                    },
                  },
                },
                required: ['type'],
              },
            },
            required: ['spokenReply', 'requiresConfirmation', 'action'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson) as {
        spokenReply?: string;
        requiresConfirmation?: boolean;
        confirmationSummary?: string;
        action?: Record<string, unknown>;
      };

      if (!parsed.spokenReply || !parsed.action?.type) {
        res.status(200).json({ fallback: true });
        return;
      }

      res.json({
        spokenReply: parsed.spokenReply,
        requiresConfirmation: Boolean(parsed.requiresConfirmation),
        confirmationSummary: parsed.confirmationSummary || '',
        action: parsed.action,
        source: 'gemini',
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Assistant routing failed';
      console.warn('Gemini /api/assistant fallback triggered:', msg);
      res.status(200).json({ fallback: true });
    }
  });

async function startLocalServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Roommate Match server running on http://0.0.0.0:${PORT}`);
  });
}

const isDirectExecution =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectExecution && !isVercel) {
  void startLocalServer();
}

export default app;
