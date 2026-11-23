import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { ArrowLeft, Volume2, Square, Mic, ArrowRight, Sparkles } from 'lucide-react';
import '../styles/phonicsLevel1.css';
import {
  PHONICS_LEVELS,
  evaluatePronunciation
} from '../utils/phonicsSpeech';
import {
  CosmicBackgroundArt,
  CartoonCatIllustration,
  PlanetSurfaceScene,
  RocketAndAstronautScene,
  StarBadgeIcon,
  ConfettiBurst
} from '../components/phonics/PhonicsIllustrations';

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function PhonicsLevel1View({ onBack }) {
  const [levelIndex, setLevelIndex] = useState(0);
  const currentLevel = PHONICS_LEVELS[levelIndex] || PHONICS_LEVELS[0];

  const displayWords = useMemo(
    () => currentLevel.sentence.split(' ').filter(Boolean),
    [currentLevel.sentence]
  );

  // Compute start character offsets for speechSynthesis onboundary mapping
  const wordOffsets = useMemo(() => {
    const offsets = [];
    let cursor = 0;
    for (const w of displayWords) {
      const idx = currentLevel.sentence.indexOf(w, cursor);
      offsets.push(idx >= 0 ? idx : cursor);
      cursor = (idx >= 0 ? idx : cursor) + w.length + 1;
    }
    return offsets;
  }, [currentLevel.sentence, displayWords]);

  const [earnedStars, setEarnedStars] = useState(0);
  const [activeWordIndex, setActiveWordIndex] = useState(-1);
  const [matchedIndices, setMatchedIndices] = useState([]);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [spokenTranscript, setSpokenTranscript] = useState('');
  const [feedback, setFeedback] = useState(null); // { tier: 'excellent'|'good'|'retry'|'info', text: string, accuracy?: number }
  const [showCelebration, setShowCelebration] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));
  const [speechUnsupportedNote, setSpeechUnsupportedNote] = useState('');

  const recognitionRef = useRef(null);
  const fallbackTimerRef = useRef(null);
  const celebrationTimerRef = useRef(null);
  const boundarySeenRef = useRef(false);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current) {
      clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    clearFallbackTimer();
    try {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore synthesis cancel issues
    }
    setIsPlayingAudio(false);
    setActiveWordIndex(-1);
  }, [clearFallbackTimer]);

  const stopRecording = useCallback(() => {
    try {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    } catch {
      // ignore
    }
    setIsRecording(false);
  }, []);

  // Cleanup timers, speech synthesis, and speech recognition on unmount
  useEffect(() => {
    return () => {
      stopAudio();
      stopRecording();
      if (celebrationTimerRef.current) {
        clearTimeout(celebrationTimerRef.current);
      }
    };
  }, [stopAudio, stopRecording]);

  const triggerCelebration = useCallback(() => {
    setShowCelebration(false);
    // Allow CSS animation to re-trigger cleanly
    setTimeout(() => {
      setShowCelebration(true);
      if (celebrationTimerRef.current) clearTimeout(celebrationTimerRef.current);
      celebrationTimerRef.current = setTimeout(() => {
        setShowCelebration(false);
      }, 2200);
    }, 20);
  }, []);

  // Speak a single tapped word for extra kid-friendly phonics support
  const handleSpeakSingleWord = (word, index) => {
    if (isRecording) return;
    stopAudio();
    setActiveWordIndex(index);

    const cleanWord = word.replace(/[^a-zA-Z0-9']/g, '');
    if (typeof window !== 'undefined' && window.speechSynthesis && cleanWord) {
      try {
        const utterance = new window.SpeechSynthesisUtterance(cleanWord);
        utterance.lang = 'en-US';
        utterance.rate = 0.8;
        utterance.pitch = 1.08;
        utterance.onend = () => setActiveWordIndex(-1);
        utterance.onerror = () => setActiveWordIndex(-1);
        window.speechSynthesis.speak(utterance);
        return;
      } catch {
        // fall through to timer clear
      }
    }
    setTimeout(() => setActiveWordIndex(-1), 650);
  };

  // Play full sentence aloud using Web Speech API (rate: 0.85) with word-by-word highlight
  const handlePlayAudio = () => {
    if (isPlayingAudio) {
      stopAudio();
      return;
    }
    if (isRecording) {
      stopRecording();
    }

    setIsPlayingAudio(true);
    setActiveWordIndex(0);
    boundarySeenRef.current = false;

    const startTimedWordFallback = () => {
      clearFallbackTimer();
      let step = 0;
      setActiveWordIndex(0);
      fallbackTimerRef.current = setInterval(() => {
        if (boundarySeenRef.current) {
          clearFallbackTimer();
          return;
        }
        step += 1;
        if (step < displayWords.length) {
          setActiveWordIndex(step);
        } else {
          clearFallbackTimer();
        }
      }, 480);
    };

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
        const utterance = new window.SpeechSynthesisUtterance(currentLevel.sentence);
        utterance.lang = 'en-US';
        utterance.rate = 0.85;
        utterance.pitch = 1.08;

        utterance.onboundary = (event) => {
          if (typeof event.charIndex === 'number') {
            boundarySeenRef.current = true;
            clearFallbackTimer();
            let found = 0;
            for (let i = 0; i < wordOffsets.length; i += 1) {
              if (event.charIndex >= wordOffsets[i]) {
                found = i;
              }
            }
            setActiveWordIndex(found);
          }
        };

        utterance.onend = () => {
          clearFallbackTimer();
          setIsPlayingAudio(false);
          setActiveWordIndex(-1);
        };

        utterance.onerror = () => {
          clearFallbackTimer();
          setIsPlayingAudio(false);
          setActiveWordIndex(-1);
        };

        startTimedWordFallback();
        window.speechSynthesis.speak(utterance);
        return;
      } catch {
        // fall through to visual-only timed reader fallback
      }
    }

    // Visual-only fallback if browser lacks speechSynthesis
    let step = 0;
    setActiveWordIndex(0);
    fallbackTimerRef.current = setInterval(() => {
      step += 1;
      if (step < displayWords.length) {
        setActiveWordIndex(step);
      } else {
        clearFallbackTimer();
        setIsPlayingAudio(false);
        setActiveWordIndex(-1);
      }
    }, 520);
  };

  // Apply evaluation result to stars, word highlights, and celebration
  const applySpeechResult = useCallback(
    (transcript) => {
      setSpokenTranscript(transcript);
      const result = evaluatePronunciation(currentLevel.sentence, transcript);
      setMatchedIndices(result.matchedIndices);
      setEarnedStars((prev) => Math.max(prev, result.stars));
      setFeedback({
        tier: result.tier,
        text: result.feedback,
        accuracy: result.accuracy
      });
      if (result.stars === 3) {
        triggerCelebration();
      }
    },
    [currentLevel.sentence, triggerCelebration]
  );

  // Start or stop Web Speech Recognition API
  const handleRecordClick = () => {
    if (isRecording) {
      stopRecording();
      return;
    }

    stopAudio();

    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    if (!SpeechRecognitionCtor) {
      setSpeechSupported(false);
      setSpeechUnsupportedNote(
        'Voice recording is not supported in this browser. Tap "Simulate Pass (Demo)" below to try the celebration!'
      );
      setFeedback({
        tier: 'info',
        text: 'Voice recognition is unavailable on this browser. Try Simulate Pass (Demo) below!'
      });
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 2;
      recognitionRef.current = recognition;

      let latestTranscript = '';
      let evaluated = false;

      recognition.onstart = () => {
        setIsRecording(true);
        setSpokenTranscript('');
        setMatchedIndices([]);
        setFeedback({
          tier: 'info',
          text: 'Speak now! Read the sentence out loud.'
        });
      };

      recognition.onresult = (event) => {
        let combined = '';
        let hasFinal = false;
        for (let i = 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          combined += `${res[0]?.transcript || ''} `;
          if (res.isFinal) hasFinal = true;
        }
        latestTranscript = combined.trim();
        setSpokenTranscript(latestTranscript);

        // Live-highlight matched words as the child speaks
        const liveEval = evaluatePronunciation(currentLevel.sentence, latestTranscript);
        setMatchedIndices(liveEval.matchedIndices);

        if (hasFinal && !evaluated) {
          evaluated = true;
          applySpeechResult(latestTranscript);
        }
      };

      recognition.onerror = (event) => {
        setIsRecording(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setSpeechSupported(false);
          setSpeechUnsupportedNote(
            'Microphone permission was blocked. Allow mic access or use "Simulate Pass (Demo)" below.'
          );
          setFeedback({
            tier: 'info',
            text: 'Microphone access is blocked. You can still test with Simulate Pass (Demo)!'
          });
        } else if (event.error === 'no-speech') {
          setFeedback({
            tier: 'retry',
            text: 'Almost! Listen again and try one more time.'
          });
        } else {
          setSpeechSupported(false);
          setSpeechUnsupportedNote(
            'Speech recognition could not start here. Use "Simulate Pass (Demo)" below to test!'
          );
          setFeedback({
            tier: 'retry',
            text: 'Almost! Listen again and try one more time.'
          });
        }
      };

      recognition.onend = () => {
        setIsRecording(false);
        if (!evaluated && latestTranscript) {
          evaluated = true;
          applySpeechResult(latestTranscript);
        }
      };

      recognition.start();
    } catch {
      setIsRecording(false);
      setSpeechSupported(false);
      setSpeechUnsupportedNote(
        'Voice recording could not start on this device. Use "Simulate Pass (Demo)" below to test!'
      );
    }
  };

  // Fallback demo trigger so any browser can test the full 3-star pass & Next Level flow
  const handleSimulatePass = () => {
    stopAudio();
    stopRecording();
    applySpeechResult(currentLevel.sentence);
  };

  const handleNextLevel = () => {
    stopAudio();
    stopRecording();
    const nextIdx = (levelIndex + 1) % PHONICS_LEVELS.length;
    setLevelIndex(nextIdx);
    setEarnedStars(0);
    setMatchedIndices([]);
    setSpokenTranscript('');
    setFeedback(null);
    setShowCelebration(false);
  };

  const handleBack = () => {
    stopAudio();
    stopRecording();
    if (typeof onBack === 'function') {
      onBack();
    } else if (typeof window !== 'undefined') {
      window.history.back();
    }
  };

  const hasPassed = earnedStars >= 3;

  return (
    <div className="phonics-outer-stage">
      <div className="phonics-mobile-frame" role="main" aria-label="Phonics Journey Level 1">
        {/* Swirling Cosmic Nebula, Twinkling Stars & Shooting Meteors */}
        <CosmicBackgroundArt />

        {/* Celebration Star-Burst Confetti */}
        <ConfettiBurst active={showCelebration} />

        {/* 1. Top Navigation */}
        <header className="phonics-top-bar">
          <button
            type="button"
            className="phonics-back-btn"
            onClick={handleBack}
            aria-label="Go back"
            title="Back"
          >
            <ArrowLeft size={26} strokeWidth={3} />
          </button>

          <span className="phonics-top-pill">Phonics Journey</span>
        </header>

        {/* 2. Central Game Card */}
        <section className="phonics-stage-center">
          <div className="phonics-game-card">
            {/* Overlapping Top Pill Badge: LV 1 + 3 Large Stars */}
            <div
              className="phonics-level-badge"
              aria-label={`${currentLevel.title}, ${earnedStars} of 3 stars earned`}
            >
              <span className="phonics-level-label">{currentLevel.title}</span>
              <div className="phonics-stars-row">
                {[1, 2, 3].map((starNum) => (
                  <StarBadgeIcon
                    key={`${currentLevel.level}-${starNum}-${earnedStars >= starNum}`}
                    earned={earnedStars >= starNum}
                    size={28}
                    delayMs={(starNum - 1) * 110}
                  />
                ))}
              </div>
            </div>

            {/* 3. Crisp White Storybook Content Box */}
            <div className="phonics-storybook-box">
              <div className="phonics-illustration-wrap">
                <CartoonCatIllustration
                  isSpeaking={isPlayingAudio}
                  isExcited={hasPassed}
                />
              </div>

              <p className="phonics-sentence" aria-live="polite">
                {displayWords.map((word, idx) => {
                  const isActive = activeWordIndex === idx;
                  const isMatched = matchedIndices.includes(idx);
                  return (
                    <span
                      key={`${currentLevel.level}-w-${idx}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSpeakSingleWord(word, idx)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSpeakSingleWord(word, idx);
                        }
                      }}
                      className={`phonics-word ${isActive ? 'is-active' : ''} ${
                        !isActive && isMatched ? 'is-matched' : ''
                      }`}
                      title={`Tap to hear "${word}"`}
                    >
                      {word}
                    </span>
                  );
                })}
              </p>
            </div>

            {/* Feedback & Spoken Transcript Pill */}
            {feedback && (
              <div
                className={`phonics-feedback-box tier-${feedback.tier}`}
                role="status"
                aria-live="polite"
              >
                <span>{feedback.text}</span>
                {spokenTranscript && (
                  <span className="phonics-transcript-pill">
                    Heard: &ldquo;{spokenTranscript}&rdquo;
                    {typeof feedback.accuracy === 'number' ? ` (${feedback.accuracy}%)` : ''}
                  </span>
                )}
              </div>
            )}

            {/* 4. Interactive Action Buttons (Stacked Vertically) */}
            <div className="phonics-actions-stack">
              {hasPassed ? (
                <button
                  type="button"
                  className="phonics-btn-3d phonics-btn-next"
                  onClick={handleNextLevel}
                >
                  <Sparkles size={22} strokeWidth={2.6} />
                  <span>Great Job! Next Level</span>
                  <ArrowRight size={22} strokeWidth={3} />
                </button>
              ) : null}

              <button
                type="button"
                className="phonics-btn-3d phonics-btn-play"
                onClick={handlePlayAudio}
                aria-pressed={isPlayingAudio}
              >
                {isPlayingAudio ? (
                  <Square size={22} fill="#FFFFFF" strokeWidth={2.5} />
                ) : (
                  <Volume2 size={24} strokeWidth={2.8} />
                )}
                <span>{isPlayingAudio ? 'STOP AUDIO' : 'PLAY AUDIO'}</span>
              </button>

              <button
                type="button"
                className={`phonics-btn-3d phonics-btn-record ${isRecording ? 'is-recording' : ''}`}
                onClick={handleRecordClick}
                aria-pressed={isRecording}
              >
                <Mic size={24} strokeWidth={2.8} />
                <span>{isRecording ? 'LISTENING...' : 'RECORD'}</span>
              </button>

              {!speechSupported && !hasPassed && (
                <>
                  {speechUnsupportedNote && (
                    <div className="phonics-feedback-box tier-info" style={{ fontSize: '0.82rem' }}>
                      <span>{speechUnsupportedNote}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    className="phonics-btn-demo"
                    onClick={handleSimulatePass}
                  >
                    <Sparkles size={18} />
                    <span>Simulate Pass (Demo)</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>

        {/* 5. Bottom Foreground Scene: Curved Planet Surface + Rocket & Chibi Astronaut */}
        <div className="phonics-bottom-scene">
          <PlanetSurfaceScene />
          <RocketAndAstronautScene isCelebrating={hasPassed} />
        </div>
      </div>
    </div>
  );
}
