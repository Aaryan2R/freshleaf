"use client";

import { FormEvent, useEffect, useRef, useState } from "react";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

type ProduceChatWidgetProps = {
  qrToken: string;
  produceName: string;
  language: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSpeakText: (text: string) => void;
};

const chatCopy: Record<string, {
  fabLabel: string;
  title: string;
  subtitle: string;
  welcome: (name: string) => string;
  placeholder: string;
  send: string;
  micUnsupported: string;
  listening: string;
  clear: string;
  remaining: string;
  starters: string[];
}> = {
  English: {
    fabLabel: "Ask AI",
    title: "Produce Assistant",
    subtitle: "Chat scoped to this item only",
    welcome: (name) => `Hi! Ask me anything about ${name} — storage, washing/boiling, portions, or nutrition.`,
    placeholder: "Type or tap mic to ask...",
    send: "Send",
    micUnsupported: "Voice input is not supported in this browser. Please type or tap a question.",
    listening: "Listening... speak now",
    clear: "Clear",
    remaining: "questions left",
    starters: [
      "Should I wash or boil it first?",
      "How much sugar in 1 serving?",
      "How long will it stay fresh?"
    ]
  },
  Hindi: {
    fabLabel: "सवाल पूछें",
    title: "उपज सहायक",
    subtitle: "केवल इसी उपज के बारे में चैट",
    welcome: (name) => `नमस्ते! ${name} के बारे में कुछ भी पूछें — रखने का तरीका, धोना/उबालना, मात्रा या पोषण।`,
    placeholder: "लिखें या माइक से बोलें...",
    send: "भेजें",
    micUnsupported: "इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है। कृपया टाइप करें।",
    listening: "सुन रहे हैं... अभी बोलें",
    clear: "साफ़ करें",
    remaining: "प्रश्न शेष",
    starters: [
      "क्या इसे पहले धोना या उबालना चाहिए?",
      "1 हिस्से में कितनी शुगर है?",
      "यह कितने दिन ताज़ा रहेगा?"
    ]
  },
  Marathi: {
    fabLabel: "प्रश्न विचारा",
    title: "उत्पादन सहाय्यक",
    subtitle: "फक्त या उत्पादनापुरती चॅट",
    welcome: (name) => `नमस्कार! ${name} बद्दल काहीही विचारा — साठवणूक, धुणे/उकळणे, प्रमाण किंवा पोषण.`,
    placeholder: "लिहा किंवा माइकवर बोला...",
    send: "पाठवा",
    micUnsupported: "या ब्राउझरमध्ये व्हॉइस इनपुट उपलब्ध नाही. कृपया टाइप करा.",
    listening: "ऐकत आहे... आता बोला",
    clear: "साफ करा",
    remaining: "प्रश्न शिल्लक",
    starters: [
      "हे आधी धुवावे की उकळावे?",
      "१ वाट्यामध्ये किती साखर आहे?",
      "हे किती दिवस ताजे राहील?"
    ]
  }
};

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

export function ProduceChatWidget({
  qrToken,
  produceName,
  language,
  open,
  onOpenChange,
  onSpeakText
}: ProduceChatWidgetProps) {
  const copy = chatCopy[language] || chatCopy.English;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [micNote, setMicNote] = useState("");
  const [remaining, setRemaining] = useState<number>(10);
  const listRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  // Strictly reset conversation whenever qrToken changes (item-scoped chat)
  useEffect(() => {
    setMessages([
      {
        id: `welcome-${qrToken}`,
        role: "assistant",
        text: copy.welcome(produceName)
      }
    ]);
    setInput("");
    setMicNote("");
    setRemaining(10);
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
      setListening(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrToken]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, open, busy]);

  async function sendMessage(textToSend?: string) {
    const clean = (textToSend ?? input).trim();
    if (!clean || busy) return;
    if (textToSend === undefined) setInput("");
    setMicNote("");

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean
    };
    const nextHistory = [...messages, userMsg].slice(-8);
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          language,
          qrToken,
          history: nextHistory
            .filter((m) => !m.id.startsWith("welcome-"))
            .slice(0, -1)
            .map((m) => ({ role: m.role, text: m.text }))
        })
      });
      const data = await response.json();
      const replyText = data.answer || (response.ok ? "Please try the FAQ cards above." : data.error || "Please try again.");
      if (typeof data.remaining === "number") {
        setRemaining(data.remaining);
      }
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: replyText }
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: "assistant", text: "Connection issue. Please tap one of the pre-approved FAQ cards above." }
      ]);
    } finally {
      setBusy(false);
    }
  }

  function toggleVoiceInput() {
    setMicNote("");
    if (listening && recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicNote(copy.micUnsupported);
      return;
    }
    const rec = new SpeechRec();
    rec.lang = language === "Hindi" ? "hi-IN" : language === "Marathi" ? "mr-IN" : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() || "";
      setListening(false);
      if (transcript) {
        setInput(transcript);
        void sendMessage(transcript);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setMicNote("Could not hear clearly. Please tap mic again or type.");
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  function clearChat() {
    setMessages([{ id: `welcome-${qrToken}-${Date.now()}`, role: "assistant", text: copy.welcome(produceName) }]);
    setMicNote("");
  }

  return (
    <div className="chat-widget-root">
      {open ? (
        <section className="chat-window" role="dialog" aria-label={`${copy.title} for ${produceName}`}>
          <header className="chat-window-header">
            <div>
              <strong>{produceName} · {copy.title}</strong>
              <span>{copy.subtitle} · {remaining} {copy.remaining}</span>
            </div>
            <div className="chat-header-actions">
              <button type="button" className="chat-header-btn" onClick={clearChat}>{copy.clear}</button>
              <button type="button" className="chat-header-btn" aria-label="Close chat" onClick={() => onOpenChange(false)}>✕</button>
            </div>
          </header>

          <div className="chat-messages" ref={listRef}>
            {messages.map((msg) => (
              <div key={msg.id} className={`chat-bubble-row is-${msg.role}`}>
                <div className={`chat-bubble is-${msg.role}`}>
                  <p>{msg.text}</p>
                  {msg.role === "assistant" ? (
                    <button
                      type="button"
                      className="chat-speak-btn"
                      onClick={() => onSpeakText(msg.text)}
                      aria-label="Listen to reply"
                    >
                      🔊 Listen
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
            {busy ? (
              <div className="chat-bubble-row is-assistant">
                <div className="chat-bubble is-assistant is-typing">Thinking…</div>
              </div>
            ) : null}
          </div>

          <div className="chat-starters">
            {copy.starters.map((starter) => (
              <button
                key={starter}
                type="button"
                className="chat-starter-chip"
                disabled={busy}
                onClick={() => void sendMessage(starter)}
              >
                {starter}
              </button>
            ))}
          </div>

          {micNote ? <div className="chat-mic-note">{micNote}</div> : null}
          {listening ? <div className="chat-mic-note is-listening">🎙️ {copy.listening}</div> : null}

          <form className="chat-input-bar" onSubmit={handleSubmit}>
            <button
              type="button"
              className={`chat-mic-btn${listening ? " is-listening" : ""}`}
              onClick={toggleVoiceInput}
              aria-label="Speak your question"
              title="Speak question"
            >
              🎙️
            </button>
            <input
              maxLength={220}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={copy.placeholder}
            />
            <button type="submit" className="chat-send-btn" disabled={busy || !input.trim()}>
              {copy.send}
            </button>
          </form>
        </section>
      ) : null}

      <button
        type="button"
        className="chat-fab"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
      >
        <span aria-hidden="true">{open ? "✕" : "💬"}</span>
        <span>{open ? "Close" : `${copy.fabLabel}: ${produceName.split("(")[0].trim()}`}</span>
      </button>
    </div>
  );
}
