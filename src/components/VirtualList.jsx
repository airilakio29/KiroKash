import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';

/**
 * Lightweight variable-height VirtualList supporting:
 * 1) Inner scroll container mode (`scrollContainerRef` passed) — e.g. chat messages, conversation lists
 * 2) Ancestor / window scroll mode (no `scrollContainerRef`) — e.g. Transactions, Spot Jimat feed
 *    Automatically detects `.main-wrapper` scroll container or falls back to `window`.
 *
 * Uses measured item heights cached by key so variable-height cards, message bubbles,
 * and date headers render smoothly without layout jumps or scroll trapping.
 */

function findScrollParent(node) {
  if (typeof window === 'undefined' || !node) return null;
  let parent = node.parentElement;
  while (parent && parent !== document.body && parent !== document.documentElement) {
    const style = window.getComputedStyle(parent);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return window;
}

const MeasuredRow = React.memo(function MeasuredRow({ itemKey, onHeightChange, children }) {
  const rowRef = useRef(null);

  useEffect(() => {
    const el = rowRef.current;
    if (!el || typeof onHeightChange !== 'function') return undefined;

    const measure = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) onHeightChange(itemKey, h);
    };

    measure();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    return undefined;
  }, [itemKey, onHeightChange]);

  return <div ref={rowRef}>{children}</div>;
});

export function VirtualList({
  items = [],
  estimateItemHeight = 76,
  overscan = 6,
  virtualizeThreshold = 20,
  gap = 0,
  getItemKey,
  renderItem,
  scrollContainerRef = null,
  className = '',
  style = {},
  innerClassName = '',
  innerStyle = {},
  role,
  ariaLabel
}) {
  const listRef = useRef(null);
  const heightsRef = useRef(new Map());
  const [measureTick, setMeasureTick] = useState(0);
  const [viewport, setViewport] = useState({ scrollTop: 0, height: 800, listOffsetTop: 0 });

  const shouldVirtualize = items.length > virtualizeThreshold;

  const keyFor = useCallback(
    (item, index) => {
      if (typeof getItemKey === 'function') return getItemKey(item, index);
      return item?.id ?? item?.key ?? index;
    },
    [getItemKey]
  );

  const handleHeightChange = useCallback((key, nextHeight) => {
    const rounded = Math.round(nextHeight);
    const prev = heightsRef.current.get(key);
    if (prev !== rounded) {
      heightsRef.current.set(key, rounded);
      setMeasureTick((t) => t + 1);
    }
  }, []);

  // Compute cumulative item offsets & total height
  const layout = useMemo(() => {
    const count = items.length;
    const offsets = new Float64Array(count);
    const sizes = new Float64Array(count);
    let total = 0;

    for (let i = 0; i < count; i += 1) {
      const k = keyFor(items[i], i);
      const est = typeof estimateItemHeight === 'function' ? estimateItemHeight(items[i], i) : estimateItemHeight;
      const measured = heightsRef.current.get(k);
      const h = measured != null && measured > 0 ? measured : est;
      offsets[i] = total;
      sizes[i] = h;
      total += h + (i < count - 1 ? gap : 0);
    }

    return { offsets, sizes, total };
    // measureTick triggers recalculation when ResizeObserver captures real heights
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, estimateItemHeight, gap, keyFor, measureTick]);

  // Track scroll position of either explicit container or nearest scroll ancestor / window
  useEffect(() => {
    if (!shouldVirtualize || typeof window === 'undefined') return undefined;

    const target = scrollContainerRef?.current || findScrollParent(listRef.current) || window;
    let rafId = 0;

    const updateViewport = () => {
      rafId = 0;
      const listEl = listRef.current;
      if (!listEl) return;

      if (target === window) {
        const rect = listEl.getBoundingClientRect();
        const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
        const listOffsetTop = rect.top + scrollTop;
        setViewport((prev) => {
          const next = { scrollTop, height: window.innerHeight || 800, listOffsetTop };
          if (
            Math.abs(prev.scrollTop - next.scrollTop) < 8 &&
            prev.height === next.height &&
            Math.abs(prev.listOffsetTop - next.listOffsetTop) < 8
          ) {
            return prev;
          }
          return next;
        });
      } else {
        const containerRect = target.getBoundingClientRect();
        const listRect = listEl.getBoundingClientRect();
        const scrollTop = target.scrollTop || 0;
        const listOffsetTop = listRect.top - containerRect.top + scrollTop;
        setViewport((prev) => {
          const next = { scrollTop, height: target.clientHeight || 600, listOffsetTop };
          if (
            Math.abs(prev.scrollTop - next.scrollTop) < 8 &&
            prev.height === next.height &&
            Math.abs(prev.listOffsetTop - next.listOffsetTop) < 8
          ) {
            return prev;
          }
          return next;
        });
      }
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateViewport);
      }
    };

    updateViewport();
    target.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      target.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [shouldVirtualize, scrollContainerRef, items.length]);

  // Binary search visible window
  const { startIndex, endIndex, topSpacer, bottomSpacer } = useMemo(() => {
    const count = items.length;
    if (!shouldVirtualize || count === 0) {
      return { startIndex: 0, endIndex: count - 1, topSpacer: 0, bottomSpacer: 0 };
    }

    const relTop = Math.max(0, viewport.scrollTop - viewport.listOffsetTop);
    const relBottom = relTop + viewport.height;
    const { offsets, sizes, total } = layout;

    // Binary search for first item whose bottom >= relTop
    let lo = 0;
    let hi = count - 1;
    let firstVisible = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid] + sizes[mid] >= relTop) {
        firstVisible = mid;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }

    // Scan forward for last item whose top <= relBottom
    let lastVisible = firstVisible;
    while (lastVisible < count - 1 && offsets[lastVisible] <= relBottom) {
      lastVisible += 1;
    }

    const start = Math.max(0, firstVisible - overscan);
    const end = Math.min(count - 1, lastVisible + overscan);
    const top = start > 0 ? offsets[start] : 0;
    const renderedBottom = offsets[end] + sizes[end];
    const bottom = Math.max(0, total - renderedBottom);

    return {
      startIndex: start,
      endIndex: end,
      topSpacer: top,
      bottomSpacer: bottom
    };
  }, [items.length, shouldVirtualize, viewport, layout, overscan]);

  if (!shouldVirtualize) {
    return (
      <div ref={listRef} className={className} style={style} role={role} aria-label={ariaLabel}>
        <div
          className={innerClassName}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: gap ? `${gap}px` : undefined,
            ...innerStyle
          }}
        >
          {items.map((item, idx) => (
            <React.Fragment key={keyFor(item, idx)}>{renderItem(item, idx)}</React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  const visibleSlice = [];
  for (let i = startIndex; i <= endIndex; i += 1) {
    const item = items[i];
    const k = keyFor(item, i);
    visibleSlice.push(
      <MeasuredRow key={k} itemKey={k} onHeightChange={handleHeightChange}>
        {renderItem(item, i)}
      </MeasuredRow>
    );
  }

  return (
    <div
      ref={listRef}
      className={className}
      style={{ position: 'relative', ...style }}
      role={role}
      aria-label={ariaLabel}
    >
      {topSpacer > 0 && <div style={{ height: `${topSpacer}px`, flexShrink: 0 }} aria-hidden="true" />}
      <div
        className={innerClassName}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: gap ? `${gap}px` : undefined,
          ...innerStyle
        }}
      >
        {visibleSlice}
      </div>
      {bottomSpacer > 0 && <div style={{ height: `${bottomSpacer}px`, flexShrink: 0 }} aria-hidden="true" />}
    </div>
  );
}

/**
 * Pure helper to compute responsive grid column count & chunk items into rows
 * for virtualizing multi-column card grids (e.g. Spot Jimat community feed).
 */
export function chunkIntoRows(items = [], columns = 1) {
  const safeCols = Math.max(1, Math.floor(columns));
  const rows = [];
  for (let i = 0; i < items.length; i += safeCols) {
    rows.push(items.slice(i, i + safeCols));
  }
  return rows;
}

export default VirtualList;
