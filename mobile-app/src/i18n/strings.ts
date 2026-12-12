import { useApp } from '@/store/AppStore';

/**
 * Interface wording in each app language. Course content comes from the server already in the
 * learner's language; these are the app's own labels. A missing key or language falls back to English.
 */
const en = {
  nextStop: 'Next stop',
  forYou: 'For you',
  saved: 'Saved',
  like: 'Like',
  liked: 'Liked',
  unlike: 'Unlike',
  comment: 'Comment',
  comments: 'Comments',
  save: 'Save',
  removeFromList: 'Remove from My List',
  check: 'Check',
  quickCheck: 'Quick check',
  share: 'Share',
  sound: 'Sound',
  soundOn: 'Turn sound on',
  soundOff: 'Turn sound off',
  openCourse: 'Open course',
  more: 'more',
  less: 'less',
  showMore: 'Show full description',
  showLess: 'Show less',
  playReel: 'Play reel',
  pauseReel: 'Pause reel',
  noSavedReels: 'No saved reels yet',
  noSavedReelsHint: 'Tap the bookmark on any reel to keep it here.',
  noReels: 'No reels yet',
  noReelsHint: 'Your institute has not published any reels.',
  correctXp: 'Correct · +5 XP',
  notQuite: 'Not quite',
  continue: 'Continue',
  skip: 'Skip',
  keepScrolling: 'Nice! Keep scrolling',
  reels: 'Reels',
  open: 'Open',
  answerQuick: 'Quick check · tap to answer',
  swipeHint: 'Swipe up for the next reel',
  endQuizTitle: 'Quick check',
  answer: 'Answer',
  watchAgain: 'Watch again',
  seekReel: 'Reel position',
  likedReel: 'Liked',
  reelShare: (title: string, duration: string) => `${title}, a ${duration} reel on Curiomate`,
} as const;

type Strings = { [K in keyof typeof en]: (typeof en)[K] extends (...a: infer A) => string ? (...a: A) => string : string };

// English only for now. Add a table per language here to bring one back.
const tables: Record<string, Partial<Strings>> = { en: en as Strings };

export function stringsFor(language: string): Strings {
  return { ...(en as Strings), ...(tables[language] ?? {}) };
}

/** The app's labels in the learner's chosen language. */
export function useT(): Strings {
  const { state } = useApp();
  return stringsFor(state.language);
}
