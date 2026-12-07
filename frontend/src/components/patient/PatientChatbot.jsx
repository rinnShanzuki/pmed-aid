import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  Send,
  X,
  RotateCcw,
  Sparkles,
  ArrowRight,
  MessageSquareHeart,
  Loader2,
} from 'lucide-react';
import api from '../../services/api';

function formatMessageLine(line) {
  const parts = String(line).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function RichMessage({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <div className="pmed-chat-rich">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} style={{ height: 6 }} />;
        return (
          <div key={i} className={line.trim().startsWith('•') ? 'pmed-chat-bullet' : 'pmed-chat-line'}>
            {formatMessageLine(line)}
          </div>
        );
      })}
    </div>
  );
}

export default function PatientChatbot() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);
  const [messages, setMessages] = useState([]);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  async function loadWelcome() {
    setLoadingOverview(true);
    setError('');
    try {
      const { data } = await api.get('/patient/assistant/overview');
      const payload = data?.data || {};
      setSummary(payload.contextSummary || null);
      setMessages([
        {
          id: `welcome-${Date.now()}`,
          role: 'assistant',
          text:
            payload.welcomeMessage ||
            "Hello! I'm your PMed-Aid Care Assistant. Ask me about your medication schedule, prescriptions, or adherence.",
          suggestions: payload.suggestions || [
            'When is my next dose?',
            'What are my medications?',
            'How is my adherence?',
          ],
          quickLinks: payload.quickLinks || [],
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setMessages([
        {
          id: `welcome-fallback-${Date.now()}`,
          role: 'assistant',
          text:
            "Hello! I'm your **PMed-Aid Care Assistant**.\nAsk me about your next scheduled dose, prescription instructions, missed doses, or adherence progress.",
          suggestions: [
            'When is my next dose?',
            'What are my medications?',
            'How is my adherence?',
            'What if I missed a dose?',
          ],
          quickLinks: [{ label: 'Medication Schedule', path: '/patient/schedule' }],
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoadingOverview(false);
    }
  }

  useEffect(() => {
    if (open && messages.length === 0 && !loadingOverview) {
      loadWelcome();
    }
  }, [open]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [messages, sending, open]);

  async function sendMessage(rawText) {
    const trimmed = String(rawText ?? input).trim();
    if (!trimmed || sending) return;

    if (trimmed.length > 1000) {
      setError('Please keep your message under 1000 characters.');
      return;
    }

    setError('');
    setInput('');
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const historyPayload = nextHistory.slice(-8).map((m) => ({
        role: m.role,
        content: m.text,
      }));
      const { data } = await api.post('/patient/assistant/chat', {
        message: trimmed,
        history: historyPayload,
      });
      const payload = data?.data || {};
      if (payload.contextSummary) setSummary(payload.contextSummary);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: payload.reply || 'I could not process that request right now.',
          suggestions: payload.suggestions || [],
          quickLinks: payload.quickLinks || [],
          timestamp: payload.timestamp || new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.response?.data?.errors?.[0]?.msg ||
        'Unable to reach PMed-Aid Assistant right now. Please try again.';
      setError(msg);
    } finally {
      setSending(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    sendMessage();
  }

  function handleNavigate(path) {
    if (!path) return;
    navigate(path);
    if (window.innerWidth <= 640) setOpen(false);
  }

  return (
    <div className="pmed-chatbot-root">
      {open && (
        <div className="pmed-chat-panel" role="dialog" aria-label="PMed-Aid Care Assistant">
          {/* Header */}
          <div className="pmed-chat-header">
            <div className="pmed-chat-title-wrap">
              <div className="pmed-chat-avatar">
                <Bot size={19} />
              </div>
              <div>
                <div className="pmed-chat-title">
                  PMed-Aid Care Assistant
                  <span className="pmed-chat-ai-badge">
                    <Sparkles size={10} /> AI
                  </span>
                </div>
                <div className="pmed-chat-subtitle">
                  {summary?.linked
                    ? `${summary.activeMedsCount} active med(s) · ${summary.adherenceRate}% adherence`
                    : 'Medication & schedule guide'}
                </div>
              </div>
            </div>
            <div className="pmed-chat-header-actions">
              <button
                type="button"
                className="pmed-chat-icon-btn"
                onClick={loadWelcome}
                title="Reset conversation"
                disabled={loadingOverview || sending}
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                className="pmed-chat-icon-btn"
                onClick={() => setOpen(false)}
                title="Close assistant"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="pmed-chat-messages">
            {loadingOverview && messages.length === 0 ? (
              <div className="pmed-chat-loading">
                <Loader2 size={18} className="pmed-spin" />
                Loading your medication profile...
              </div>
            ) : (
              messages.map((msg, index) => {
                const isLatestAssistant =
                  msg.role === 'assistant' && index === messages.length - 1 && !sending;
                return (
                  <div
                    key={msg.id}
                    className={`pmed-chat-msg ${msg.role === 'user' ? 'user' : 'assistant'}`}
                  >
                    <div className="pmed-chat-bubble">
                      <RichMessage text={msg.text} />

                      {msg.role === 'assistant' && msg.quickLinks?.length > 0 && (
                        <div className="pmed-chat-links">
                          {msg.quickLinks.map((lnk) => (
                            <button
                              key={lnk.path}
                              type="button"
                              className="pmed-chat-link-btn"
                              onClick={() => handleNavigate(lnk.path)}
                            >
                              {lnk.label}
                              <ArrowRight size={13} />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {isLatestAssistant && msg.suggestions?.length > 0 && (
                      <div className="pmed-chat-suggestions">
                        {msg.suggestions.map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            className="pmed-chat-chip"
                            onClick={() => sendMessage(sug)}
                          >
                            {sug}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {sending && (
              <div className="pmed-chat-msg assistant">
                <div className="pmed-chat-bubble pmed-chat-typing">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}

            {error && <div className="pmed-chat-error">{error}</div>}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <form className="pmed-chat-input-bar" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask in English or Tagalog (e.g. Ano ang gamot ko?)..."
              maxLength={1000}
              disabled={sending}
            />
            <button
              type="submit"
              className="pmed-chat-send-btn"
              disabled={sending || !input.trim()}
              aria-label="Send message"
            >
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Pill */}
      <button
        type="button"
        className={`pmed-chat-fab ${open ? 'is-open' : ''}`}
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Close Care Assistant' : 'Open Care Assistant'}
      >
        {open ? <X size={20} /> : <MessageSquareHeart size={20} />}
        <span>{open ? 'Close Assistant' : 'Ask PMed AI'}</span>
      </button>
    </div>
  );
}
