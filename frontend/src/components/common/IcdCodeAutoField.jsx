import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  fetchNlmIcdSuggestions,
  searchLocalIcdRvu,
  suggestIcdRvuCode,
} from '../../utils/icdRvuCatalog';

export default function IcdCodeAutoField({
  diagnosis = '',
  procedure = '',
  value = '',
  onChange,
  inputStyle,
  label = 'Code No. (ICD / RVU)',
  resetKey,
}) {
  const [open, setOpen] = useState(false);
  const [matchedDesc, setMatchedDesc] = useState('');
  const [apiResults, setApiResults] = useState([]);
  const [loadingApi, setLoadingApi] = useState(false);

  const containerRef = useRef(null);
  const manuallyEditedRef = useRef(false);
  const hasSavedInitialRef = useRef(Boolean(value));
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  // Reset tracking when the modal/patient opens or switches
  useEffect(() => {
    manuallyEditedRef.current = false;
    hasSavedInitialRef.current = Boolean(latestValueRef.current);
    setMatchedDesc('');
    setOpen(false);
  }, [resetKey]);

  // Close suggestion dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Auto-match ICD / RVU code when diagnosis or procedure changes (unless manually overridden or pre-saved)
  useEffect(() => {
    if (manuallyEditedRef.current || hasSavedInitialRef.current) return undefined;

    const diag = String(diagnosis || '').trim();
    const proc = String(procedure || '').trim();

    if (!diag && !proc) {
      if (latestValueRef.current) onChange('');
      setMatchedDesc('');
      return undefined;
    }

    const localMatch = suggestIcdRvuCode(diag, proc);
    if (localMatch) {
      if (latestValueRef.current !== localMatch.code) {
        onChange(localMatch.code);
      }
      setMatchedDesc(`Auto: ${localMatch.description}`);
      return undefined;
    }

    if (diag.length < 3) {
      setMatchedDesc('');
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingApi(true);
      const remote = await fetchNlmIcdSuggestions(diag, controller.signal);
      setLoadingApi(false);
      if (controller.signal.aborted || manuallyEditedRef.current || hasSavedInitialRef.current) return;
      if (remote.length > 0) {
        const best = remote[0];
        const procMatch = suggestIcdRvuCode('', proc);
        const combined = procMatch ? `${best.code} / ${procMatch.code}` : best.code;
        onChange(combined);
        setMatchedDesc(`Auto: ${best.label}`);
      } else {
        setMatchedDesc('');
      }
    }, 380);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [diagnosis, procedure, resetKey]);

  // Search suggestions when dropdown is open and user types in either Code or Diagnosis
  const searchTerm = open && value && manuallyEditedRef.current ? value : (value || diagnosis || procedure);
  const localSuggestions = searchLocalIcdRvu(searchTerm);

  useEffect(() => {
    if (!open) return undefined;
    const q = String(searchTerm || '').trim();
    if (q.length < 3) {
      setApiResults([]);
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const remote = await fetchNlmIcdSuggestions(q, controller.signal);
      if (!controller.signal.aborted) {
        setApiResults(remote);
      }
    }, 280);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [open, searchTerm]);

  const seenCodes = new Set();
  const mergedSuggestions = [...localSuggestions, ...apiResults].filter((item) => {
    if (seenCodes.has(item.code)) return false;
    seenCodes.add(item.code);
    return true;
  }).slice(0, 10);

  async function handleAutoMatchClick() {
    manuallyEditedRef.current = false;
    hasSavedInitialRef.current = false;
    const diag = String(diagnosis || '').trim();
    const proc = String(procedure || '').trim();
    const localMatch = suggestIcdRvuCode(diag, proc);
    if (localMatch) {
      onChange(localMatch.code);
      setMatchedDesc(`Auto: ${localMatch.description}`);
      return;
    }
    if (diag.length >= 3) {
      setLoadingApi(true);
      const remote = await fetchNlmIcdSuggestions(diag);
      setLoadingApi(false);
      if (remote.length > 0) {
        onChange(remote[0].code);
        setMatchedDesc(`Auto: ${remote[0].label}`);
        return;
      }
    }
    setOpen(true);
  }

  return (
    <div ref={containerRef} className="modal-form-group" style={{ marginBottom: 0, position: 'relative' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <label style={{ marginBottom: 0 }}>{label}</label>
        {(diagnosis?.trim() || procedure?.trim()) && (
          <button
            type="button"
            onClick={handleAutoMatchClick}
            title="Auto-detect ICD-10 / RVS code from Final Diagnosis & Procedure"
            style={{
              background: 'none',
              border: 'none',
              padding: 0,
              color: '#38bdf8',
              fontSize: '0.72rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
            }}
          >
            <Sparkles size={11} /> Auto-match
          </button>
        )}
      </div>

      <input
        style={inputStyle}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          manuallyEditedRef.current = true;
          hasSavedInitialRef.current = false;
          setMatchedDesc('');
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={loadingApi ? 'Matching ICD-10...' : 'Auto-fills or type code (e.g. I10)'}
        autoComplete="off"
      />

      <div style={{ fontSize: '0.72rem', color: matchedDesc ? '#38bdf8' : 'var(--admin-text-muted, #94a3b8)', marginTop: 4, minHeight: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {loadingApi ? 'Looking up ICD-10 code...' : matchedDesc || 'Optional — auto-matches diagnosis'}
      </div>

      {open && mergedSuggestions.length > 0 && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% - 14px)',
            left: 0,
            right: 0,
            minWidth: 260,
            maxHeight: 220,
            overflowY: 'auto',
            zIndex: 60,
            background: 'var(--admin-card-bg, #0f172a)',
            border: '1px solid var(--admin-card-border, #334155)',
            borderRadius: 8,
            boxShadow: '0 10px 25px rgba(0,0,0,0.35)',
          }}
        >
          {mergedSuggestions.map((item) => (
            <button
              key={`${item.type}-${item.code}`}
              type="button"
              onClick={() => {
                manuallyEditedRef.current = true;
                hasSavedInitialRef.current = false;
                onChange(item.code);
                setMatchedDesc(`${item.type}: ${item.label}`);
                setOpen(false);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                width: '100%',
                textAlign: 'left',
                padding: '7px 10px',
                background: 'transparent',
                border: 'none',
                borderBottom: '1px solid var(--admin-card-border, rgba(148,163,184,0.15))',
                color: 'var(--admin-text, #f8fafc)',
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(56, 189, 248, 0.12)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                <strong style={{ color: '#38bdf8', marginRight: 6 }}>{item.code}</strong>
                <span>{item.label}</span>
              </span>
              <span style={{ fontSize: '0.68rem', color: 'var(--admin-text-muted, #94a3b8)', flexShrink: 0 }}>
                {item.type}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
