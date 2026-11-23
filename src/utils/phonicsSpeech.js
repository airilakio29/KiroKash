/**
 * Phonics Journey — Speech Matching & Level Data Utilities
 * Pure, framework-free functions for normalizing and scoring children's spoken reading.
 */

export const PHONICS_LEVELS = [
  {
    level: 1,
    title: 'LV 1',
    sentence: 'The little cat eats from its bowl.',
    illustration: 'cat-bowl',
    hint: 'Sound out each word slowly and clearly!'
  },
  {
    level: 2,
    title: 'LV 2',
    sentence: 'A happy cat jumps to the moon.',
    illustration: 'cat-bowl',
    hint: 'Great work! Ready for a cosmic jump?'
  },
  {
    level: 3,
    title: 'LV 3',
    sentence: 'The bright star glows in the sky.',
    illustration: 'cat-bowl',
    hint: 'Shine bright like a space explorer!'
  }
];

/**
 * Normalize text into an array of lowercase alphanumeric words (ignoring punctuation).
 */
export function normalizeWords(text) {
  if (!text || typeof text !== 'string') return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

/**
 * Simple Levenshtein distance for gentle child-speech forgiveness on longer words.
 */
function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j += 1) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[a.length][b.length];
}

function isWordMatch(targetWord, spokenWord) {
  if (targetWord === spokenWord) return true;
  // Allow 1-character slip for words of length >= 4 (common with kids' ASR transcripts)
  if (targetWord.length >= 4 && spokenWord.length >= 4 && editDistance(targetWord, spokenWord) <= 1) {
    return true;
  }
  return false;
}

/**
 * Evaluate a spoken transcript against a target storybook sentence.
 *
 * Scoring tiers:
 * - 80%+ match -> 3 glowing stars, passed = true ("Great Job! Next Level →")
 * - 50%–79% match -> 2 stars, encourage retrying for 3 stars
 * - Under 50% -> 0 stars, gentle prompt ("Almost! Listen again and try one more time.")
 */
export function evaluatePronunciation(targetSentence, spokenTranscript) {
  const targetWords = normalizeWords(targetSentence);
  const spokenWords = normalizeWords(spokenTranscript);

  if (targetWords.length === 0) {
    return {
      accuracy: 0,
      stars: 0,
      matchedIndices: [],
      matchedCount: 0,
      totalWords: 0,
      passed: false,
      tier: 'retry',
      feedback: 'Almost! Listen again and try one more time.'
    };
  }

  // Greedy multiset match so repeated words like "the" are counted fairly
  const usedSpoken = new Array(spokenWords.length).fill(false);
  const matchedIndices = [];

  targetWords.forEach((targetWord, targetIdx) => {
    const matchIdx = spokenWords.findIndex(
      (spokenWord, idx) => !usedSpoken[idx] && isWordMatch(targetWord, spokenWord)
    );
    if (matchIdx !== -1) {
      usedSpoken[matchIdx] = true;
      matchedIndices.push(targetIdx);
    }
  });

  const matchedCount = matchedIndices.length;
  const accuracy = Math.round((matchedCount / targetWords.length) * 100);

  if (accuracy >= 80) {
    return {
      accuracy,
      stars: 3,
      matchedIndices,
      matchedCount,
      totalWords: targetWords.length,
      passed: true,
      tier: 'excellent',
      feedback: 'Great Job! You read it like a space star!'
    };
  }

  if (accuracy >= 50) {
    return {
      accuracy,
      stars: 2,
      matchedIndices,
      matchedCount,
      totalWords: targetWords.length,
      passed: false,
      tier: 'good',
      feedback: 'Awesome effort! Try one more time to earn all 3 stars!'
    };
  }

  return {
    accuracy,
    stars: 0,
    matchedIndices,
    matchedCount,
    totalWords: targetWords.length,
    passed: false,
    tier: 'retry',
    feedback: 'Almost! Listen again and try one more time.'
  };
}
