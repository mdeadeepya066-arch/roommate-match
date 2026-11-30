import {
  AppTab,
  AssistantResolution,
  ChatThread,
  FilterState,
  FlatListing,
  FoodPreference,
  FurnishingType,
  LanguageCode,
  SleepHabit,
  UserProfile,
} from '../types';
import {
  getCityAndStateForLocality,
  getStateForCity,
  isSupportedCity,
  isSupportedState,
  resolveLocationFromText,
  SupportedCity,
  SupportedState,
  UNSUPPORTED_STATE_MESSAGE,
} from '../data/locations';
import { parseVoiceOrTextQuery } from './voiceParser';
import {
  buildExtractedFieldsSummary,
  extractProfileUpdatesFromText,
  sanitizeProfilePatch,
} from './profileExtractor';

export interface AssistantContext {
  activeTab: AppTab;
  viewMode: 'grid' | 'map';
  selectedListing: FlatListing | null;
  activeChatListing: FlatListing | null;
  activeThread: ChatThread | null;
  filters: FilterState;
  userProfile: UserProfile;
  filteredListings: FlatListing[];
}

function formatInr(val: number): string {
  return `₹${val.toLocaleString('en-IN')}`;
}

function formatProfileConfirmReply(summaryItems: string[]): string {
  const joined = summaryItems.join('; ');
  return `I've populated your profile form with ${joined}. Would you like me to save your updated profile?`;
}

function summarizeListing(listing: FlatListing): string {
  const lead = listing.roommates[0];
  return `${listing.title} in ${listing.location}, ${listing.city}, ${listing.state} (${listing.bhk}, ${listing.furnishing}). Monthly rent is ${formatInr(listing.rent)} with a ${formatInr(listing.deposit)} deposit. ${listing.availableRooms} of ${listing.totalRooms} rooms open (${listing.moveInDate}). ${lead ? `Lead roommate is ${lead.name}, ${lead.role} at ${lead.organization} (${lead.foodPreference}, ${lead.sleepingHabit}).` : ''}`;
}

export function routeLocalAssistantCommand(
  rawText: string,
  _language: LanguageCode,
  ctx: AssistantContext
): AssistantResolution {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const focusListing = ctx.selectedListing || ctx.activeChatListing || ctx.filteredListings[0] || null;

  // 1. Navigation commands
  if (
    /(go to|open|show|switch to)/.test(lower) &&
    /(discover|home|listings|flats list)/.test(lower) &&
    !/(in |under |below |furnished|vegetarian|cheapest|near )/.test(lower)
  ) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'navigate', tab: 'discover' },
      spokenReply: 'Opening the Discover page.',
    };
  }

  if (
    /(open|go to|show|check)/.test(lower) &&
    /(messages|inbox|chat|chats)/.test(lower) &&
    !/(send|reply|read|ask)/.test(lower)
  ) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'navigate', tab: 'messages' },
      spokenReply: 'Opening your Messages.',
    };
  }

  if (
    /(open|go to|show|view)/.test(lower) &&
    /(profile|my profile)/.test(lower) &&
    !/(save|update|change|vegetarian|budget)/.test(lower)
  ) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'navigate', tab: 'profile' },
      spokenReply: 'Showing your Profile.',
    };
  }

  if (/(open|go to|show|view)/.test(lower) && /(plan|plans|subscription|plus|upgrade)/.test(lower)) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'navigate', tab: 'plans' },
      spokenReply: 'Opening Plans.',
    };
  }

  // 2. Read latest message
  if (/(read|what is|latest|last|check)/.test(lower) && /(message|reply|chat)/.test(lower)) {
    const thread = ctx.activeThread;
    const latest = thread?.messages[thread.messages.length - 1];
    if (!thread || !latest) {
      return {
        source: 'local',
        requiresConfirmation: false,
        action: { type: 'read_latest_message' },
        spokenReply: 'You do not have any messages to read right now.',
      };
    }

    const speaker = latest.sender === 'user' ? 'You' : thread.roommateName;
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'read_latest_message', listingId: thread.listingId },
      spokenReply: `Latest message in your chat with ${thread.roommateName} from ${speaker}: ${latest.text}`,
    };
  }

  // 3. Send / Reply / Ask roommate message (REQUIRES CONFIRMATION)
  if (/(send a message|message this roommate|reply to this|ask whether|ask if|ask about)/.test(lower)) {
    const targetListing = ctx.selectedListing || ctx.activeChatListing || ctx.filteredListings[0] || null;
    if (!targetListing) {
      return {
        source: 'local',
        requiresConfirmation: false,
        action: { type: 'none' },
        spokenReply: 'Please select a flat or roommate first so I know who to message.',
      };
    }

    let draftMsg = text
      .replace(/^(send a message to (this )?roommate( saying| that)?|reply to this message( saying| with)?|send message( saying)?|ask whether|ask if)\s*/i, '')
      .trim();

    if (/(available|open|vacant)/.test(lower) && draftMsg.length < 28) {
      draftMsg = 'Hi! Is the room still available, and could we coordinate a visit this weekend?';
    } else if (!draftMsg || draftMsg.length < 4) {
      draftMsg = `Hi ${targetListing.roommates[0]?.name.split(' ')[0] || 'there'}, I'm interested in your ${targetListing.location} flat and would love to connect!`;
    }

    const rmName = targetListing.roommates[0]?.name || 'the roommate';
    return {
      source: 'local',
      requiresConfirmation: true,
      confirmationSummary: `Send to ${rmName} (${targetListing.location}): "${draftMsg}"`,
      action: {
        type: 'send_message',
        listingId: targetListing.id,
        messageText: draftMsg,
      },
      spokenReply: `Should I send this message to ${rmName}: "${draftMsg}"? Please confirm.`,
    };
  }

  // 4. Comprehensive Profile Extraction, Population & Saving (REQUIRES CONFIRMATION)
  const extractedProfile = extractProfileUpdatesFromText(text, 'en-IN', ctx.userProfile);
  if (extractedProfile.hasProfileIntent) {
    if (extractedProfile.clarificationQuestion) {
      return {
        source: 'local',
        requiresConfirmation: false,
        action: { type: 'none' },
        spokenReply: extractedProfile.clarificationQuestion,
      };
    }

    if (Object.keys(extractedProfile.updates).length > 0) {
      const summary = extractedProfile.extractedFieldsSummary;
      const warningsSuffix =
        extractedProfile.warnings.length > 0
          ? ` (${extractedProfile.warnings.join(' ')})`
          : '';
      return {
        source: 'local',
        requiresConfirmation: true,
        confirmationSummary: `Review updated fields (${summary.join(' · ')}) and confirm saving`,
        extractedFieldsSummary: summary,
        action: {
          type: 'update_profile',
          tab: 'profile',
          profilePatch: extractedProfile.updates,
        },
        spokenReply: `${formatProfileConfirmReply(summary)}${warningsSuffix}`,
      };
    }

    if (extractedProfile.wantsImmediateSave) {
      return {
        source: 'local',
        requiresConfirmation: true,
        confirmationSummary: 'Save your current profile details',
        action: { type: 'save_profile', tab: 'profile' },
        spokenReply: 'Should I save your profile details now? Please confirm.',
      };
    }
  }

  // 5. Listing details Q&A (context-aware for selectedListing, activeChatListing, or top listing)
  if (
    focusListing &&
    (/(tell me more about this|about this flat|describe this|this flat|this room)/.test(lower) ||
      /(what is the monthly rent|how much is the rent|rent of this)/.test(lower) ||
      /(how many rooms|rooms available|available rooms)/.test(lower) ||
      /(roommate details|who lives here|tell me about the roommate)/.test(lower) ||
      /(deposit|amenities|facilities)/.test(lower))
  ) {
    if (/(rent|monthly rent)/.test(lower)) {
      return {
        source: 'local',
        requiresConfirmation: false,
        action: { type: 'none' },
        spokenReply: `The monthly rent for ${focusListing.title} in ${focusListing.location} is ${formatInr(focusListing.rent)}, with a ${formatInr(focusListing.deposit)} security deposit.`,
      };
    }

    if (/(how many rooms|rooms available|available rooms)/.test(lower)) {
      return {
        source: 'local',
        requiresConfirmation: false,
        action: { type: 'none' },
        spokenReply: `There ${focusListing.availableRooms === 1 ? 'is' : 'are'} ${focusListing.availableRooms} of ${focusListing.totalRooms} rooms available here (${focusListing.moveInDate}).`,
      };
    }

    if (/(roommate|who lives)/.test(lower)) {
      const rmSummaries = focusListing.roommates
        .map(
          (r) =>
            `${r.name}, ${r.age}, ${r.role} at ${r.organization} (${r.foodPreference}, ${r.sleepingHabit}, ${r.workRoutine})`
        )
        .join('; ');
      return {
        source: 'local',
        requiresConfirmation: false,
        action: { type: 'none' },
        spokenReply: `Current roommates: ${rmSummaries}.`,
      };
    }

    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'none' },
      spokenReply: summarizeListing(focusListing),
    };
  }

  // 6. Map / Grid toggle
  if (/(map view|show map|open map)/.test(lower)) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'toggle_view_mode', viewMode: 'map' },
      spokenReply: 'Switching Discover to Google Map view.',
    };
  }
  if (/(grid view|list view|show list)/.test(lower)) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'toggle_view_mode', viewMode: 'grid' },
      spokenReply: 'Switching Discover back to Grid view.',
    };
  }

  // 7. Clear / Reset filters
  if (/(clear|reset|remove all)\s*(the )?(filters|search)/.test(lower)) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'clear_filters' },
      spokenReply: 'Cleared all filters and showing all available flats.',
    };
  }

  // 8. Sorting & Cheapest flat
  if (/(cheapest|lowest rent|lowest price|budget friendly)/.test(lower)) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'sort_listings', sortBy: 'rent-asc' },
      spokenReply: 'Sorting flats from lowest to highest rent so the cheapest available flat appears first.',
    };
  }

  if (/(best compatibility|sort by compatibility|highest match)/.test(lower)) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'sort_listings', sortBy: 'compatibility' },
      spokenReply: 'Sorting listings by highest roommate compatibility score.',
    };
  }

  // 9. Discover / Filter queries (Andhra Pradesh & Telangana only)
  const parsed = parseVoiceOrTextQuery(text, 'en-IN');
  if (parsed.unsupportedLocationNotice) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'none' },
      spokenReply: UNSUPPORTED_STATE_MESSAGE,
    };
  }

  let nearCollegeState: SupportedState | null = null;
  let nearCollegeCity: SupportedCity | null = null;
  let nearCollegeLocation: string | null = null;
  if (/(near my college|near college|near university|near campus)/.test(lower)) {
    const org = ctx.userProfile.organization.toLowerCase();
    if (org.includes('sv university') || org.includes('svu') || org.includes('tirupati')) {
      nearCollegeState = 'Andhra Pradesh';
      nearCollegeCity = 'Tirupati';
      nearCollegeLocation = 'SV University area';
    } else if (org.includes('nit') || org.includes('warangal')) {
      nearCollegeState = 'Telangana';
      nearCollegeCity = 'Warangal';
      nearCollegeLocation = 'Hanamkonda';
    } else if (org.includes('jntu')) {
      nearCollegeState = 'Telangana';
      nearCollegeCity = 'Hyderabad';
      nearCollegeLocation = 'Kukatpally';
    } else if (org.includes('uoh') || org.includes('central university')) {
      nearCollegeState = 'Telangana';
      nearCollegeCity = 'Hyderabad';
      nearCollegeLocation = 'Kondapur';
    } else if (org.includes('iiit')) {
      nearCollegeState = 'Telangana';
      nearCollegeCity = 'Hyderabad';
      nearCollegeLocation = 'Gachibowli';
    } else {
      nearCollegeCity = isSupportedCity(ctx.userProfile.city) ? ctx.userProfile.city : 'Hyderabad';
      nearCollegeState = getStateForCity(nearCollegeCity) || 'Telangana';
      nearCollegeLocation = ctx.userProfile.preferredLocation || null;
    }
  }

  const roomsMatch = lower.match(/\b([1-3])\s*(?:or more\s*)?rooms?\b/);
  const minRooms = roomsMatch ? parseInt(roomsMatch[1], 10) : null;

  const chosenState = nearCollegeState || parsed.state || null;
  const chosenCity = nearCollegeCity || parsed.city || null;
  const chosenLocation = nearCollegeLocation || parsed.location || null;

  const hasFilterIntent =
    Boolean(chosenState) ||
    Boolean(chosenCity) ||
    Boolean(chosenLocation) ||
    Boolean(parsed.maxRent) ||
    Boolean(parsed.furnishing) ||
    Boolean(parsed.foodPreference) ||
    Boolean(parsed.sleepingHabit) ||
    Boolean(minRooms);

  if (hasFilterIntent) {
    const locDisplay = [chosenLocation, chosenCity, chosenState].filter(Boolean).join(', ');
    const summaryBits = [
      locDisplay ? `Location: ${locDisplay}` : null,
      parsed.maxRent ? `Under ${formatInr(parsed.maxRent)}` : null,
      parsed.furnishing || null,
      parsed.foodPreference || null,
      parsed.sleepingHabit || null,
      minRooms ? `${minRooms}+ rooms` : null,
    ].filter(Boolean);

    return {
      source: 'local',
      requiresConfirmation: false,
      action: {
        type: 'apply_filters',
        state: chosenState,
        city: chosenCity,
        location: chosenLocation,
        maxBudget: parsed.maxRent,
        furnishing: parsed.furnishing as FurnishingType | null,
        foodPreference: parsed.foodPreference as FoodPreference | null,
        sleepingHabit: parsed.sleepingHabit as SleepHabit | null,
        minAvailableRooms: minRooms,
      },
      spokenReply: `Applying filters (${summaryBits.join(' · ')}) and showing matching flats on Discover.`,
    };
  }

  // 10. Conversational fallback mentioning current page context
  const pageHint =
    ctx.selectedListing
      ? `viewing ${ctx.selectedListing.title}`
      : ctx.activeTab === 'messages' && ctx.activeThread
      ? `chatting with ${ctx.activeThread.roommateName}`
      : `on the ${ctx.activeTab} page`;

  return {
    source: 'local',
    requiresConfirmation: false,
    action: { type: 'none' },
    spokenReply: `You're currently ${pageHint}. Try asking me to filter flats in Andhra Pradesh or Telangana (like "Find a flat in Madhurawada, Visakhapatnam" or "Show rooms in Vijayawada under 8,000"), update your profile, explain a flat's rent or rooms, or read your latest message.`,
  };
}

export async function processAssistantUtterance(
  text: string,
  _language: LanguageCode,
  ctx: AssistantContext
): Promise<AssistantResolution> {
  const localProfileCheck = extractProfileUpdatesFromText(text, 'en-IN', ctx.userProfile);

  if (localProfileCheck.clarificationQuestion && Object.keys(localProfileCheck.updates).length === 0) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'none' },
      spokenReply: localProfileCheck.clarificationQuestion,
    };
  }

  const locCheck = resolveLocationFromText(text);
  if (
    locCheck.unsupportedMention &&
    !locCheck.state &&
    !locCheck.city &&
    !locCheck.locality
  ) {
    return {
      source: 'local',
      requiresConfirmation: false,
      action: { type: 'none' },
      spokenReply: UNSUPPORTED_STATE_MESSAGE,
    };
  }

  try {
    const response = await fetch('/api/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        language: 'en-IN',
        context: {
          activeTab: ctx.activeTab,
          viewMode: ctx.viewMode,
          selectedListing: ctx.selectedListing,
          activeChatListing: ctx.activeChatListing,
          latestMessage: ctx.activeThread?.messages[ctx.activeThread.messages.length - 1] || null,
          activeThreadRoommate: ctx.activeThread?.roommateName || null,
          filters: ctx.filters,
          userProfile: ctx.userProfile,
          topListings: ctx.filteredListings.slice(0, 4).map((l) => ({
            id: l.id,
            title: l.title,
            state: l.state,
            city: l.city,
            location: l.location,
            rent: l.rent,
            furnishing: l.furnishing,
            availableRooms: l.availableRooms,
          })),
        },
      }),
    });

    if (response.ok) {
      const data = (await response.json()) as Partial<AssistantResolution> & {
        fallback?: boolean;
      };
      if (!data.fallback && data.spokenReply && data.action) {
        const isGeminiProfile = data.action.type === 'update_profile';
        const shouldForceProfileMerge =
          isGeminiProfile ||
          (localProfileCheck.hasProfileIntent &&
            Object.keys(localProfileCheck.updates).length > 0);

        if (shouldForceProfileMerge) {
          const geminiPatch = sanitizeProfilePatch(
            data.action.profilePatch as Record<string, unknown> | undefined,
            ctx.userProfile
          );
          const mergedLifestyle = Array.from(
            new Set([
              ...(localProfileCheck.updates.lifestyleTags || []),
              ...(geminiPatch.lifestyleTags || []),
            ])
          ).slice(0, 10);

          const mergedPatch: Partial<UserProfile> = {
            ...localProfileCheck.updates,
            ...geminiPatch,
            ...(mergedLifestyle.length > 0 ? { lifestyleTags: mergedLifestyle } : {}),
          };

          if (Object.keys(mergedPatch).length === 0) {
            return routeLocalAssistantCommand(text, 'en-IN', ctx);
          }

          const summary = buildExtractedFieldsSummary(mergedPatch, 'en-IN');
          const reply = isGeminiProfile
            ? data.spokenReply
            : formatProfileConfirmReply(summary);

          return {
            spokenReply: reply,
            action: {
              type: 'update_profile',
              tab: 'profile',
              profilePatch: mergedPatch,
            },
            requiresConfirmation: true,
            confirmationSummary:
              data.confirmationSummary || `Review updated fields (${summary.join(' · ')}) and confirm saving`,
            extractedFieldsSummary: summary,
            source: 'gemini',
          };
        }

        if (data.action.type === 'apply_filters') {
          const rawState = data.action.state;
          const rawCity = data.action.city;
          const rawLoc = data.action.location;

          const locInfo = rawLoc ? getCityAndStateForLocality(rawLoc) : null;
          const resolvedCity =
            (isSupportedCity(rawCity) ? rawCity : null) || locInfo?.city || locCheck.city || null;
          const resolvedState =
            (isSupportedState(rawState) ? rawState : null) ||
            (resolvedCity ? getStateForCity(resolvedCity) : null) ||
            locCheck.state ||
            null;
          const resolvedLocality = locInfo?.locality || locCheck.locality || null;

          return {
            spokenReply: data.spokenReply,
            action: {
              ...data.action,
              state: resolvedState,
              city: resolvedCity,
              location: resolvedLocality,
            },
            requiresConfirmation: Boolean(data.requiresConfirmation),
            confirmationSummary: data.confirmationSummary,
            source: 'gemini',
          };
        }

        return {
          spokenReply: data.spokenReply,
          action: data.action,
          requiresConfirmation: Boolean(data.requiresConfirmation),
          confirmationSummary: data.confirmationSummary,
          source: 'gemini',
        };
      }
    }
  } catch {
    // Graceful local command router fallback below
  }

  return routeLocalAssistantCommand(text, 'en-IN', ctx);
}
