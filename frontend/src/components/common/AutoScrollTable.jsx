import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Play, Pause } from 'lucide-react';

/**
 * AutoScrollTable
 * Keeps table at a fixed height and automatically scrolls rows upwards
 * in a smooth continuous live ticker loop for monitoring dashboards.
 *
 * Rules:
 * - When hovered or manually scrolled: pauses immediately.
 * - When mouse is no longer hovering: resumes auto-scrolling IMMEDIATELY
 *   from wherever the user left it, without delay or jumping.
 */
export default function AutoScrollTable({
  children,
  maxHeight = 380,
  speed = 0.5, // pixels per frame at 60fps (~30px/sec)
  pauseDuration = 2500, // pause at bottom/top in ms
  itemsCount = 0,
  className = '',
  style = {}
}) {
  const containerRef = useRef(null);
  const [isEnabled, setIsEnabled] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const [isScrollable, setIsScrollable] = useState(false);

  const isPausedAtEndRef = useRef(false);
  const pauseTimerRef = useRef(null);
  const scrollPosRef = useRef(0);

  // Check if content exceeds container height
  const checkScrollable = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const canScroll = el.scrollHeight > el.clientHeight + 15;
    setIsScrollable(canScroll);
    if (!canScroll) {
      el.scrollTop = 0;
      scrollPosRef.current = 0;
    }
  }, []);

  useEffect(() => {
    checkScrollable();
    const el = containerRef.current;
    if (!el) return;

    window.addEventListener('resize', checkScrollable);
    const observer = new ResizeObserver(checkScrollable);
    observer.observe(el);

    return () => {
      window.removeEventListener('resize', checkScrollable);
      observer.disconnect();
    };
  }, [checkScrollable, itemsCount]);

  // Main animation frame loop
  useEffect(() => {
    const el = containerRef.current;
    if (!el || !isEnabled || !isScrollable) return;

    let animId;

    const step = () => {
      // Only scroll when NOT hovered, NOT paused at end, and enabled
      if (!isHovered && !isPausedAtEndRef.current && isEnabled && el) {
        const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 3;

        if (atBottom) {
          isPausedAtEndRef.current = true;
          pauseTimerRef.current = setTimeout(() => {
            if (!el) return;
            el.scrollTo({ top: 0, behavior: 'smooth' });
            // Wait for smooth scroll up to complete
            setTimeout(() => {
              scrollPosRef.current = 0;
              isPausedAtEndRef.current = false;
            }, 1000);
          }, pauseDuration);
        } else {
          scrollPosRef.current += speed;
          el.scrollTop = scrollPosRef.current;
        }
      } else if (el) {
        // While paused or hovered, keep scrollPosRef synced with actual scrollTop
        scrollPosRef.current = el.scrollTop;
      }

      animId = requestAnimationFrame(step);
    };

    animId = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(animId);
      if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
    };
  }, [isEnabled, isHovered, isScrollable, speed, pauseDuration]);

  // Mouse Enter: Pause scrolling immediately
  const handleMouseEnter = () => {
    setIsHovered(true);
    if (containerRef.current) {
      scrollPosRef.current = containerRef.current.scrollTop;
    }
  };

  // Mouse Leave: Resume auto-scrolling IMMEDIATELY on its own from current position!
  const handleMouseLeave = () => {
    if (containerRef.current) {
      scrollPosRef.current = containerRef.current.scrollTop;
      // If user manually scrolled away from the bottom, reset the end pause so it scrolls right away
      const atBottom = containerRef.current.scrollTop + containerRef.current.clientHeight >= containerRef.current.scrollHeight - 3;
      if (!atBottom) {
        isPausedAtEndRef.current = false;
        if (pauseTimerRef.current) clearTimeout(pauseTimerRef.current);
      }
    }
    setIsHovered(false);
  };

  // On native scroll event: sync scrollPosRef immediately
  const handleScroll = () => {
    if (containerRef.current) {
      scrollPosRef.current = containerRef.current.scrollTop;
    }
  };

  const getStatusText = () => {
    if (!isScrollable) return null;
    if (!isEnabled) return 'Auto-Scroll Off';
    if (isHovered) return 'Paused (Hovering)';
    return 'Live Auto-Scroll Active';
  };

  const getStatusColor = () => {
    if (!isEnabled) return '#64748b';
    if (isHovered) return '#f59e0b';
    return '#16a34a';
  };

  return (
    <div className={`auto-scroll-table-wrapper ${className}`} style={{ position: 'relative', ...style }}>
      {isScrollable && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
          padding: '0 2px',
          fontSize: '0.8rem',
          color: '#64748b'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: getStatusColor(),
                display: 'inline-block',
                boxShadow: isEnabled && !isHovered ? '0 0 8px rgba(34, 197, 94, 0.6)' : 'none',
                transition: 'all 0.2s ease',
                animation: isEnabled && !isHovered ? 'livePulse 1.8s infinite' : 'none'
              }}
            />
            <span style={{ fontWeight: 600, color: getStatusColor(), fontSize: '0.78rem' }}>
              {getStatusText()}
            </span>
            <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
              ({itemsCount} items)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              onClick={() => setIsEnabled(prev => !prev)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                background: isEnabled ? 'rgba(34, 197, 94, 0.08)' : 'rgba(100, 116, 139, 0.1)',
                color: isEnabled ? '#15803d' : '#64748b',
                border: `1px solid ${isEnabled ? 'rgba(34, 197, 94, 0.25)' : 'rgba(100, 116, 139, 0.2)'}`,
                borderRadius: 14,
                padding: '3px 10px',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.2s ease'
              }}
              title={isEnabled ? 'Click to Pause Auto-Scroll' : 'Click to Resume Auto-Scroll'}
            >
              {isEnabled ? <Pause size={12} /> : <Play size={12} fill="currentColor" />}
              {isEnabled ? 'Pause' : 'Play'}
            </button>
          </div>
        </div>
      )}

      <div
        ref={containerRef}
        className="id-table-container auto-scroll-container"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onScroll={handleScroll}
        style={{
          maxHeight: `${maxHeight}px`,
          overflowY: 'auto',
          overflowX: 'auto',
          position: 'relative',
          borderRadius: 8,
          border: '1px solid #e2e8f0',
        }}
      >
        {children}
      </div>

      <style>{`
        @keyframes livePulse {
          0% { transform: scale(0.92); opacity: 0.8; }
          50% { transform: scale(1.18); opacity: 1; }
          100% { transform: scale(0.92); opacity: 0.8; }
        }
        .auto-scroll-container thead th {
          position: sticky !important;
          top: 0 !important;
          z-index: 5 !important;
          background-color: #f8fafc !important;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
        }
        [data-theme="dark"] .auto-scroll-container {
          border-color: #1e293b !important;
          background-color: #0f172a !important;
        }
        [data-theme="dark"] .auto-scroll-container thead th {
          background-color: #162035 !important;
          border-bottom-color: #1e293b !important;
          color: #94a3b8 !important;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3) !important;
        }
        .auto-scroll-container::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        .auto-scroll-container::-webkit-scrollbar-track {
          background: transparent;
        }
        .auto-scroll-container::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 4px;
        }
        .auto-scroll-container::-webkit-scrollbar-thumb:hover {
          background: #94a3b8;
        }
        [data-theme="dark"] .auto-scroll-container::-webkit-scrollbar-thumb {
          background: #334155;
        }
      `}</style>
    </div>
  );
}
