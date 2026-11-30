import {
  CompatibilityBreakdown,
  CompatibilityResult,
  FlatListing,
  ParsedVoiceQuery,
  UserProfile,
} from '../types';

export function computeCompatibility(
  listing: FlatListing,
  userProfile: UserProfile,
  activeVoiceQuery?: ParsedVoiceQuery | null
): CompatibilityResult {
  const leadRoommate = listing.roommates[0];
  if (!leadRoommate) {
    return {
      score: 75,
      summaryLabel: 'Good Match',
      reasons: ['Available room ready for move-in'],
      breakdown: [],
    };
  }

  const targetFood = activeVoiceQuery?.foodPreference || userProfile.foodPreference;
  const targetSleep = activeVoiceQuery?.sleepingHabit || userProfile.sleepingHabit;
  const targetRoutine = activeVoiceQuery?.workRoutine || userProfile.workRoutine;
  const targetRole = activeVoiceQuery?.rolePreference || userProfile.role;
  const targetBudget = activeVoiceQuery?.maxRent || userProfile.maxBudget;
  const targetLifestyleTags = [
    ...userProfile.lifestyleTags,
    ...(activeVoiceQuery?.lifestylePreferences || []),
  ];

  const breakdown: CompatibilityBreakdown[] = [];
  const reasons: string[] = [];

  // 1. Food Preference (25 pts)
  let foodScore = 14;
  let foodNote = `Roommate prefers ${leadRoommate.foodPreference}`;
  if (targetFood === leadRoommate.foodPreference) {
    foodScore = 25;
    foodNote = `Shared ${leadRoommate.foodPreference} kitchen`;
    reasons.push(`Both ${leadRoommate.foodPreference}`);
  } else if (targetFood === 'Flexible' || leadRoommate.foodPreference === 'Flexible') {
    foodScore = 22;
    foodNote = 'Flexible kitchen rules';
    reasons.push('Flexible kitchen habits');
  } else if (
    (targetFood === 'Vegetarian' && leadRoommate.foodPreference === 'Eggetarian') ||
    (targetFood === 'Eggetarian' && leadRoommate.foodPreference === 'Vegetarian')
  ) {
    foodScore = 18;
    foodNote = 'Veg / Eggetarian compatible';
  }
  breakdown.push({ factor: 'Food Preference', score: foodScore, maxScore: 25, note: foodNote });

  // 2. Sleeping Habits (25 pts)
  let sleepScore = 10;
  let sleepNote = `${leadRoommate.sleepingHabit} schedule`;
  if (targetSleep === leadRoommate.sleepingHabit) {
    sleepScore = 25;
    sleepNote = `Both ${leadRoommate.sleepingHabit.toLowerCase()}s`;
    reasons.push(`${leadRoommate.sleepingHabit} schedule aligns`);
  } else if (targetSleep === 'Flexible' || leadRoommate.sleepingHabit === 'Flexible') {
    sleepScore = 21;
    sleepNote = 'Respects flexible sleep hours';
    reasons.push('Flexible quiet hours');
  }
  breakdown.push({ factor: 'Sleep Schedule', score: sleepScore, maxScore: 25, note: sleepNote });

  // 3. Work / Study Routine (20 pts)
  let routineScore = 12;
  let routineNote = `${leadRoommate.workRoutine}`;
  if (targetRoutine === leadRoommate.workRoutine) {
    routineScore = 20;
    routineNote = `Same ${leadRoommate.workRoutine} rhythm`;
    reasons.push(`${leadRoommate.workRoutine} routine matches`);
  } else if (
    (targetRoutine === '9-to-6 Office' && leadRoommate.workRoutine === 'College Lectures') ||
    (targetRoutine === 'College Lectures' && leadRoommate.workRoutine === '9-to-6 Office') ||
    (targetRoutine === 'Hybrid / Tech' && leadRoommate.workRoutine === 'Work From Home')
  ) {
    routineScore = 17;
    routineNote = 'Complementary daytime routine';
    reasons.push('Daytime schedules complement each other');
  }
  breakdown.push({ factor: 'Work Routine', score: routineScore, maxScore: 20, note: routineNote });

  // 4. Profession / Role Alignment (15 pts)
  let roleScore = 10;
  let roleNote = `${leadRoommate.role} at ${leadRoommate.organization}`;
  if (targetRole === leadRoommate.role) {
    roleScore = 15;
    reasons.push(`Fellow ${leadRoommate.role.toLowerCase()}`);
  }
  breakdown.push({ factor: 'Profession Fit', score: roleScore, maxScore: 15, note: roleNote });

  // 5. Lifestyle & Budget Alignment (15 pts)
  const userTagsLower = targetLifestyleTags.map((t) => t.toLowerCase());
  const sharedTags = leadRoommate.lifestyleTags.filter((tag) =>
    userTagsLower.some(
      (ut) =>
        ut.includes(tag.toLowerCase()) ||
        tag.toLowerCase().includes(ut) ||
        (ut.includes('smoke') && tag.toLowerCase().includes('smoke')) ||
        (ut.includes('quiet') && tag.toLowerCase().includes('quiet')) ||
        (ut.includes('tidy') && tag.toLowerCase().includes('tidy')) ||
        (ut.includes('clean') && tag.toLowerCase().includes('clean')) ||
        (ut.includes('early') && tag.toLowerCase().includes('early'))
    )
  );

  let lifestyleScore = 8 + Math.min(4, sharedTags.length * 2);
  if (listing.rent <= targetBudget) {
    lifestyleScore = Math.min(15, lifestyleScore + 3);
    reasons.push(`Within ₹${targetBudget.toLocaleString('en-IN')} budget`);
  }
  const lifestyleNote =
    sharedTags.length > 0
      ? `Shared habits: ${sharedTags.slice(0, 2).join(', ')}`
      : `${leadRoommate.lifestyleTags.slice(0, 2).join(' · ')}`;
  breakdown.push({
    factor: 'Lifestyle & Budget',
    score: lifestyleScore,
    maxScore: 15,
    note: lifestyleNote,
  });

  const totalScore = Math.min(
    99,
    breakdown.reduce((sum, item) => sum + item.score, 0)
  );

  const targetLocality = activeVoiceQuery?.location || userProfile.preferredLocation;
  const targetCity = activeVoiceQuery?.city || userProfile.city;
  if (targetLocality && listing.location.toLowerCase() === targetLocality.toLowerCase()) {
    reasons.unshift(`Preferred locality: ${listing.location}, ${listing.city}`);
  } else if (targetCity && listing.city.toLowerCase() === targetCity.toLowerCase()) {
    reasons.push(`${listing.city}, ${listing.state}`);
  }

  const summaryLabel =
    totalScore >= 88
      ? 'Top Vibe Match'
      : totalScore >= 75
      ? 'Strong Match'
      : totalScore >= 60
      ? 'Balanced Match'
      : 'Partial Match';

  if (reasons.length === 0) {
    reasons.push(`${leadRoommate.role} · ${leadRoommate.workRoutine}`);
  }

  return {
    score: totalScore,
    summaryLabel,
    reasons: reasons.slice(0, 3),
    breakdown,
  };
}
