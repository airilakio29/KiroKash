import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PHONICS_LEVELS,
  normalizeWords,
  evaluatePronunciation
} from '../src/utils/phonicsSpeech.js';

describe('Phonics Journey Level 1 — Speech Scoring & UI Requirements', () => {
  const level1Sentence = PHONICS_LEVELS[0].sentence;

  it('1. normalizes words ignoring punctuation and casing', () => {
    assert.deepEqual(
      normalizeWords('The little cat eats from its bowl!'),
      ['the', 'little', 'cat', 'eats', 'from', 'its', 'bowl']
    );
  });

  it('2. awards 3 stars and passed=true on 80%+ match', () => {
    const exact = evaluatePronunciation(level1Sentence, 'The little cat eats from its bowl');
    assert.equal(exact.accuracy, 100);
    assert.equal(exact.stars, 3);
    assert.equal(exact.passed, true);
    assert.equal(exact.tier, 'excellent');

    const eightyFive = evaluatePronunciation(level1Sentence, 'the little cat eats from bowl');
    assert.ok(eightyFive.accuracy >= 80);
    assert.equal(eightyFive.stars, 3);
    assert.equal(eightyFive.passed, true);
  });

  it('3. awards 2 stars and encourages retry on 50%–79% match', () => {
    const partial = evaluatePronunciation(level1Sentence, 'the little cat eats');
    assert.ok(partial.accuracy >= 50 && partial.accuracy < 80);
    assert.equal(partial.stars, 2);
    assert.equal(partial.passed, false);
    assert.equal(partial.tier, 'good');
  });

  it('4. shows gentle encouragement prompt on under 50% match', () => {
    const low = evaluatePronunciation(level1Sentence, 'dog runs fast');
    assert.ok(low.accuracy < 50);
    assert.equal(low.stars, 0);
    assert.equal(low.passed, false);
    assert.equal(low.feedback, 'Almost! Listen again and try one more time.');
  });

  it('5. includes required cosmic palette, fonts, Web Speech APIs, and 56px+ touch targets', () => {
    const viewCode = fs.readFileSync(path.resolve('src/views/PhonicsLevel1View.jsx'), 'utf8');
    const cssCode = fs.readFileSync(path.resolve('src/styles/phonicsLevel1.css'), 'utf8');
    const htmlCode = fs.readFileSync(path.resolve('index.html'), 'utf8');

    assert.ok(htmlCode.includes('Fredoka') && htmlCode.includes('Nunito'), 'Loads Fredoka and Nunito Google Fonts');
    assert.ok(viewCode.includes('speechSynthesis'), 'Implements Web Speech Synthesis');
    assert.ok(viewCode.includes('rate = 0.85'), 'Uses kid-friendly 0.85 speech rate');
    assert.ok(viewCode.includes('SpeechRecognition') && viewCode.includes('webkitSpeechRecognition'), 'Implements SpeechRecognition API');
    assert.ok(viewCode.includes('Simulate Pass (Demo)'), 'Provides Simulate Pass (Demo) fallback');
    assert.ok(viewCode.includes('LISTENING...'), 'Switches Record button label to LISTENING...');
    assert.ok(viewCode.includes('Great Job! Next Level'), 'Shows Great Job! Next Level button on 3 stars');
    assert.ok(cssCode.includes('#22114A') && cssCode.includes('#3A176E'), 'Uses deep cosmic purple gradient');
    assert.ok(cssCode.includes('#9D34FF') && cssCode.includes('#FFD400'), 'Uses electric violet and golden yellow accents');
    assert.ok(cssCode.includes('#29B6F6') && cssCode.includes('#FF2A85'), 'Uses sky cyan and hot pink action buttons');
    assert.ok(cssCode.includes('min-height: 58px') && cssCode.includes('min-height: 56px'), 'Uses >=56px touch targets');
  });
});
