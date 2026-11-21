import React, { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';

/**
 * Animated loader for Explore: a pulsing "radar" pin with status messages
 * that rotate every few seconds, so long first-time crawls don't look stuck.
 */
export default function ExploreLoader({
  messages = ['Loading…'],
  hint = null,
  icon: Icon = MapPin,
  intervalMs = 3200,
  compact = false
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (messages.length < 2) return undefined;
    const timer = setInterval(() => {
      setIndex((i) => Math.min(i + 1, messages.length - 1));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [messages.length, intervalMs]);

  const message = messages[Math.min(index, messages.length - 1)];

  if (compact) {
    return (
      <div className="explore-loader compact" role="status" aria-live="polite">
        <span className="explore-inline-spinner" aria-hidden="true" />
        <span className="explore-loader-text" key={message}>{message}</span>
      </div>
    );
  }

  return (
    <div className="explore-loader" role="status" aria-live="polite">
      <div className="explore-loader-radar" aria-hidden="true">
        <span className="explore-loader-ring" />
        <div className="explore-loader-pin">
          <Icon size={20} />
        </div>
      </div>
      <div className="explore-loader-text" key={message}>
        {message}
        <span className="explore-loader-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </div>
      {hint && <div className="explore-loader-hint">{hint}</div>}
    </div>
  );
}

export function SkeletonLine({ width = '100%', height = 11 }) {
  return <div className="explore-skeleton" style={{ width, height }} aria-hidden="true" />;
}
