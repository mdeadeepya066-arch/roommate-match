import { ChatMessage, FlatListing, LanguageCode, UserProfile } from '../types';

export interface ChatReplyParams {
  message: string;
  language?: LanguageCode;
  listing: FlatListing | null;
  userProfile: UserProfile;
  history: ChatMessage[];
}

export interface ChatReplyResult {
  reply: string;
  source: 'gemini' | 'local';
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

function extractAmount(text: string): number | null {
  const cleaned = text.replace(/,/g, '').toLowerCase();
  const kMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) return Math.round(parseFloat(kMatch[1]) * 1000);
  const numMatch = cleaned.match(/\b(\d{4,5})\b/);
  if (numMatch) return parseInt(numMatch[1], 10);
  return null;
}

function getLastTopic(history: ChatMessage[]): string {
  const recent = history.slice(-3).map((m) => m.text.toLowerCase()).join(' ');
  if (/(rent|negotiat|discount|deposit|price|budget)/.test(recent)) return 'rent';
  if (/(visit|tomorrow|tour|timing|time|pm|am|weekend)/.test(recent)) return 'visit';
  if (/(available|move-in|move in|vacancy|rooms)/.test(recent)) return 'availability';
  if (/(veg|vegetarian|food|cook|kitchen)/.test(recent)) return 'food';
  if (/(electricity|bill|utility|maid|wifi|water)/.test(recent)) return 'utilities';
  return 'general';
}

export function generateLocalChatReply({
  message,
  listing,
  userProfile,
  history,
}: ChatReplyParams): string {
  const lower = message.toLowerCase().trim();
  const lead = listing?.roommates[0];
  const rmName = lead?.name.split(' ')[0] || 'your flatmate';
  const loc = listing?.location || 'this area';
  const userName = userProfile.name.split(' ')[0] || 'there';
  const lastTopic = getLastTopic(history);

  // 1. Gratitude / polite closing
  if (
    /^(thanks|thank you|thx|ty|ok thanks|okay thank you)[!.\s]*$/i.test(lower) ||
    /(thank you|thanks so much)/.test(lower)
  ) {
    return `You're very welcome, ${userName}! Feel free to ask anything else about our ${loc} place, or tap Masked Call whenever you'd like to talk directly.`;
  }

  // 2. Greeting
  if (/^(hi|hello|hey)[!.\s]*$/i.test(lower)) {
    return `Hi ${userName}! This is ${rmName}. Happy to help with any questions about our ${listing?.bhk || ''} flat in ${loc} — rent, timings, kitchen setup, or a visit.`;
  }

  if (!listing) {
    return `Got your message, ${userName}! Let me know which flat detail—availability, rent, food habits, or a visit—you would like to check.`;
  }

  // 3. Rent negotiation / reduction / budget
  if (
    /(reduce|negotiate|discount|lower|less|cheaper|rent|price|budget)/.test(lower) &&
    !/(deposit|advance)/.test(lower)
  ) {
    const offered = extractAmount(lower);
    if (offered && offered < listing.rent) {
      return `Right now the monthly rent for our ${loc} room is ${formatInr(listing.rent)} (with a ${formatInr(listing.deposit)} deposit). Reducing it to ${formatInr(offered)} would require the landlord's approval, which hasn't been confirmed yet—we can certainly discuss what's flexible after you check out the place.`;
    }

    if (offered && offered >= listing.rent) {
      return `Good news—the monthly rent is ${formatInr(listing.rent)} (deposit ${formatInr(listing.deposit)}), which already fits comfortably within ${formatInr(offered)}.`;
    }

    return `The monthly rent for this ${listing.furnishing.toLowerCase()} ${listing.bhk} room in ${loc} is ${formatInr(listing.rent)}, and the security deposit is ${formatInr(listing.deposit)}. Any rent negotiation would need to be confirmed with the landlord.`;
  }

  // 4. Deposit question
  if (/(deposit|advance|security)/.test(lower)) {
    return `The security deposit is ${formatInr(listing.deposit)} (refundable as per standard agreement) and monthly rent is ${formatInr(listing.rent)}.`;
  }

  // 5. Electricity bill / water / maid / utilities
  if (/(electricity|electric|power|bill|bills|utility|utilities|maintenance|maid|wifi|internet|water|split)/.test(lower)) {
    const hasWifi = listing.amenities.some((a) => /wifi|fiber|internet/i.test(a));
    const hasHousekeeping = listing.amenities.some((a) => /housekeeping|maid/i.test(a));
    const includedNotes = [
      hasWifi ? 'WiFi/fiber is set up at the flat' : null,
      hasHousekeeping ? 'housekeeping/maid service is listed in amenities' : null,
    ].filter(Boolean);

    return `The exact monthly electricity bill isn't fixed in the listing details—it varies based on AC/appliance usage and needs to be confirmed with the flatmates/landlord.${
      includedNotes.length > 0
        ? ` Note that ${includedNotes.join(' and ')}.`
        : ` Available utilities listed here include ${listing.amenities.slice(0, 3).join(', ')}.`
    }`;
  }

  // 6. Food / Vegetarian / Kitchen
  if (/(veg|vegetarian|non-veg|non veg|egg|food|cook|kitchen|meal|diet)/.test(lower)) {
    const prefs = Array.from(new Set(listing.roommates.map((r) => r.foodPreference)));
    const hasVegCook = /veg|cook/i.test(listing.description);
    if (prefs.every((p) => p === 'Vegetarian')) {
      return `Yes, definitely! ${listing.roommates.map((r) => r.name.split(' ')[0]).join(' and ')} ${
        listing.roommates.length > 1 ? 'are both' : 'is'
      } Vegetarian, and ${
        hasVegCook ? 'we keep a pure veg kitchen setup' : 'a vegetarian roommate is an ideal match here'
      }.`;
    }
    if (prefs.includes('Flexible') || prefs.includes('Eggetarian') || prefs.includes('Vegetarian')) {
      return `Yes, ${rmName} (${lead?.foodPreference}) is comfortable with vegetarian roommates. We keep the shared kitchen clean and respectful for everyone's food habits.`;
    }
    return `To be transparent, ${rmName}'s profile lists ${lead?.foodPreference}, so it's worth discussing separate cookware or kitchen preferences on a quick call.`;
  }

  // 7. Availability / Weekend / Move-in / Rooms
  if (
    /(available|availability|vacant|vacancy|open|move in|move-in|how many rooms|rooms left|this weekend)/.test(lower) &&
    !/(visit|see|tour|come|tomorrow)/.test(lower)
  ) {
    return `Yes, ${listing.availableRooms} of ${listing.totalRooms} rooms ${
      listing.availableRooms === 1 ? 'is' : 'are'
    } currently available in our ${listing.bhk} in ${loc} (${listing.moveInDate}).`;
  }

  // 8. Visit / Tour / Tomorrow / Schedule
  if (/(visit|tour|see the flat|check out|come over|tomorrow|today|evening|morning|schedule|meet)/.test(lower)) {
    return `You're welcome to come take a look, ${userName}! ${rmName} is usually around after 6:30 PM on weekdays or on weekends. Nothing is booked or confirmed yet—let me know what time slot works for you or tap Masked Call to coordinate.`;
  }

  // 9. Sleep / Noise / Work routine / Roommate details / Commute / Landmark
  if (/(\bsleep\b|\bnight\b|\bearly\b|\bquiet\b|\bnoise\b|\broutine\b|\boffice\b|\bcollege\b|\bwork\b|who lives|roommate|commute|metro|landmark|where|location)/.test(lower)) {
    return `The flat is located at ${listing.landmark}. ${lead?.name} (${lead?.age}, ${lead?.role} at ${lead?.organization}) follows a ${lead?.workRoutine} schedule and is an ${lead?.sleepingHabit}. Languages spoken: ${lead?.languages.join(', ')}.`;
  }

  // 10. Furnishing & Amenities
  if (/(furnish|furniture|ac|bed|wardrobe|desk|washing|fridge|parking|amenities)/.test(lower)) {
    return `This flat is ${listing.furnishing} and includes: ${listing.amenities.join(', ')}.`;
  }

  // 11. Follow-up aware short reply
  if (lastTopic === 'visit' && /(pm|am|works|ok|okay|yes|sure|fine|evening|weekend)/.test(lower)) {
    return `Sounds good, ${userName}! I've noted your preference—please place a quick Masked Call before heading to ${listing.landmark} so ${rmName} can confirm they're at the flat.`;
  }

  if (lastTopic === 'rent' && /(ok|okay|fair|works|fine|negotiable)/.test(lower)) {
    return `Once you see the ${listing.furnishing.toLowerCase()} room in person, everything about the ${formatInr(listing.rent)} rent and terms will be super clear. Would you like to coordinate a visit?`;
  }

  // 12. Masked call request
  if (/(call|phone|number|contact)/.test(lower)) {
    return `You can tap the Masked Call button at the top right anytime to speak privately through ${lead?.maskedRelayNumber || 'our relay'} without exposing your phone number.`;
  }

  // 13. Contextual general summary
  return `Thanks for asking about "${message.trim().slice(0, 70)}" regarding our ${listing.bhk} in ${loc}. Right now ${listing.availableRooms} room is open (${listing.moveInDate}) at ${formatInr(listing.rent)}/mo with ${lead?.foodPreference.toLowerCase()} & ${lead?.sleepingHabit.toLowerCase()} flatmates—happy to answer anything specific about utilities, visits, or house rules!`;
}

export function getSuggestedQuestionsForListing(
  listing: FlatListing | null,
  _language: LanguageCode = 'en-IN'
): string[] {
  if (!listing) {
    return [
      'Is the room available this weekend?',
      'What is the electricity bill?',
      'Can I visit the flat tomorrow?',
    ];
  }

  const lowerRent = Math.max(5000, Math.round((listing.rent - 1000) / 500) * 500);
  return [
    'Is the room available this weekend?',
    `Can you reduce the rent to ${formatInr(lowerRent)}?`,
    'Are you comfortable with vegetarian roommates?',
    'What is the electricity bill?',
    'Can I visit the flat tomorrow?',
  ];
}

export async function sendConversationalChatMessage(
  params: ChatReplyParams
): Promise<ChatReplyResult> {
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: params.message,
        language: 'en-IN',
        listing: params.listing,
        userProfile: params.userProfile,
        history: params.history.slice(-12),
      }),
    });

    if (response.ok) {
      const data = (await response.json()) as { reply?: string; fallback?: boolean };
      if (data.reply && !data.fallback) {
        return { reply: data.reply.trim(), source: 'gemini' };
      }
    }
  } catch {
    // Graceful local contextual fallback below when offline or backend unreachable
  }

  return {
    reply: generateLocalChatReply(params),
    source: 'local',
  };
}
