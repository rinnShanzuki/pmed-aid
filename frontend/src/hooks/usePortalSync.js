import { useEffect, useRef } from 'react';
import { useRealtimeSync } from '../contexts/RealtimeSyncContext';

/**
 * Subscribes safely to Socket.IO events on mount using per-handler cleanup
 * so sibling listeners on the shared socket are never removed.
 */
export function usePortalSync(events, handler) {
  const { socket } = useRealtimeSync();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  const eventKey = Array.isArray(events) ? events.join('|') : String(events || '');

  useEffect(() => {
    if (!socket || !eventKey) return;
    const list = eventKey.split('|').filter(Boolean);
    const listener = (payload) => handlerRef.current?.(payload);
    list.forEach((evt) => socket.on(evt, listener));
    return () => {
      list.forEach((evt) => socket.off(evt, listener));
    };
  }, [socket, eventKey]);
}
