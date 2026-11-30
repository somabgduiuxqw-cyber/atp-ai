import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, ChevronDown, CircleStop, Menu, MessageSquare, MessageSquarePlus, Send, ShieldCheck, Sparkles, User, X } from "lucide-react";

declare global {
  interface Window {
    puter?: {
      auth: {
        isSignedIn: () => boolean;
        signIn: () => Promise<unknown>;
        signOut: () => Promise<unknown> | void;
        getUser: () => Promise<{ username?: string; name?: string }>;
      };
      ai: {
        chat: (prompt: string | Array<{role: string; content: string}>, options?: {model?: string; stream?: boolean}) => Promise<any>;
      };
    };
  }
}

type Message = { role: "user" | "assistant"; content: string };
type Conversation = {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
};

const models = [
  { id: "gpt-5.4-nano", label: "GPT 5.4 Nano" },
  { id: "gpt-5.5", label: "GPT 5.5" },
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
  { id: "gemini-3.5-flash", label: "Gemini Flash" },
];

function storageKey(username: string) {
  return `atp-ai-chat:conversations:${username.toLowerCase()}`;
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `chat-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function titleFromMessage(value: string) {
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned.length > 34 ? `${cleaned.slice(0, 34)}…` : cleaned || "New chat";
}

export default function App() {
  const [signedIn, setSignedIn] = useState(false);
  const [username, setUsername] = useState("");
  const [model, setModel] = useState(models[0].id);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const [storageReadyFor, setStorageReadyFor] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const p = window.puter;
    if (p?.auth.isSignedIn()) {
      setSignedIn(true);
      p.auth.getUser().then(u => setUsername(u.username || u.name || "Puter user")).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!username) {
      setStorageReadyFor(null);
      setConversations([]);
      setCurrentConversationId(null);
      setMessages([]);
      return;
    }
    setStorageReadyFor(null);
    try {
      const raw = localStorage.getItem(storageKey(username));
      const saved = raw ? JSON.parse(raw) : [];
      const valid = Array.isArray(saved) ? saved.filter((item: any) =>
        item && typeof item.id === "string" && typeof item.title === "string" &&
        Array.isArray(item.messages)
      ) as Conversation[] : [];
      setConversations(valid);
      setCurrentConversationId(valid[0]?.id ?? null);
      setMessages(valid[0]?.messages ?? []);
    } catch {
      setConversations([]);
      setCurrentConversationId(null);
      setMessages([]);
    } finally {
      setStorageReadyFor(username);
    }
  }, [username]);

  useEffect(() => {
    if (!username || storageReadyFor !== username) return;
    try {
      localStorage.setItem(storageKey(username), JSON.stringify(conversations));
    } catch {
      setError("This browser could not save chat history. Check available site storage.");
    }
  }, [username, storageReadyFor, conversations]);

  useEffect(() => bottom.current?.scrollIntoView({ behavior: "smooth" }), [messages, busy]);

  const currentModel = useMemo(() => models.find(m => m.id === model)?.label ?? model, [model]);

  async function signIn() {
    setError("");
    try {
      if (!window.puter) throw new Error("Puter.js did not load. Refresh and try again.");
      await window.puter.auth.signIn();
      const u = await window.puter.auth.getUser();
      setUsername(u.username || u.name || "Puter user");
      setSignedIn(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in failed.");
    }
  }

  function createConversation() {
    if (!signedIn || !username) {
      setError("Sign in before creating a conversation.");
      return;
    }
    const conversation: Conversation = {
      id: makeId(),
      title: "New chat",
      updatedAt: Date.now(),
      messages: [],
    };
    setConversations(prev => [conversation, ...prev]);
    setCurrentConversationId(conversation.id);
    setMessages([]);
    setPrompt("");
    setError("");
    setMenuOpen(false);
  }

  function openConversation(conversation: Conversation) {
    if (busy) return;
    setCurrentConversationId(conversation.id);
    setMessages(conversation.messages);
    setPrompt("");
    setError("");
    setMenuOpen(false);
  }

  function updateConversation(id: string, nextMessages: Message[], firstUserMessage?: string) {
    setConversations(prev => {
      const found = prev.some(item => item.id === id);
      if (!found) {
        return [{
          id,
          title: titleFromMessage(firstUserMessage || nextMessages.find(m => m.role === "user")?.content || "New chat"),
          messages: nextMessages,
          updatedAt: Date.now(),
        }, ...prev];
      }
      return prev.map(item => item.id === id ? {
        ...item,
        title: item.title === "New chat" && firstUserMessage ? titleFromMessage(firstUserMessage) : item.title,
        messages: nextMessages,
        updatedAt: Date.now(),
      } : item).sort((a, b) => b.updatedAt - a.updatedAt);
    });
  }

  async function sendMessage() {
    const value = prompt.trim();
    if (!value || busy) return;
    if (!signedIn || !window.puter || !username) {
      setError("Sign in with Puter before sending a message.");
      return;
    }

    let conversationId = currentConversationId;
    let activeMessages = messages;
    if (!conversationId) {
      const fresh: Conversation = {
        id: makeId(),
        title: titleFromMessage(value),
        updatedAt: Date.now(),
        messages: [],
      };
      conversationId = fresh.id;
      activeMessages = [];
      setConversations(prev => [fresh, ...prev]);
      setCurrentConversationId(fresh.id);
    }

    const next = [...activeMessages, { role: "user" as const, content: value }];
    setPrompt("");
    setError("");
    setMessages(next);
    updateConversation(conversationId, next, value);
    setBusy(true);
    try {
      const response = await window.puter.ai.chat(
        next.map(m => ({ role: m.role, content: m.content })),
        { model }
      );
      const content = response?.message?.content;
      const answer = typeof content === "string" ? content : content?.toString?.() ?? String(response ?? "No response.");
      const completed = [...next, { role: "assistant" as const, content: answer }];
      setMessages(completed);
      updateConversation(conversationId, completed, value);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The AI request failed.");
    } finally {
      setBusy(false);
    }
  }

  function signOut() {
    try { window.puter?.auth.signOut(); } catch {}
    setSignedIn(false);
    setUsername("");
    setConversations([]);
    setCurrentConversationId(null);
    setMessages([]);
    setError("");
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand"><div className="brand-mark"><Sparkles size={19}/></div><div><b>ATP AI</b><span>ASSISTANT</span></div><button className="icon-btn mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X/></button></div>
        <button className="new-chat" onClick={createConversation}><MessageSquarePlus size={17}/> New chat</button>
        <div className="side-label">YOUR CONVERSATIONS</div>
        <div className="conversation-list">
          {!signedIn ? <div className="conversation-empty">Sign in to see your conversations.</div> :
            conversations.length === 0 ? <div className="conversation-empty">No conversations yet. Start a new chat.</div> :
            conversations.map(conversation => (
              <button
                key={conversation.id}
                className={`conversation-item ${currentConversationId === conversation.id ? "active" : ""}`}
                onClick={() => openConversation(conversation)}
                disabled={busy}
                title={conversation.title}
              >
                <MessageSquare size={15}/>
                <span>{conversation.title}</span>
              </button>
            ))
          }
        </div>
        <div className="side-spacer"/>
        <div className="side-note"><ShieldCheck size={16}/> Chat history saved in this browser</div>
        <div className="account-card">
          <div className="avatar"><User size={17}/></div>
          <div className="account-text"><b>{signedIn ? username || "Puter user" : "Not signed in"}</b><span>{signedIn ? "Puter account" : "Sign in to start"}</span></div>
          <span className="status-dot"/>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMenuOpen(true)} aria-label="Open menu"><Menu/></button>
          <div className="top-title">AI Workspace <span className="beta">BETA</span></div>
          <div className="top-actions">
            <div className="model-select"><Sparkles size={15}/><select value={model} onChange={e => setModel(e.target.value)} aria-label="Choose model">{models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select><ChevronDown size={14}/></div>
            {signedIn ? <button className="signin signed" onClick={signOut}>Sign out</button> : <button className="signin" onClick={signIn}>Sign in</button>}
          </div>
        </header>

        <section className="chat-area">
          {messages.length === 0 ? (
            <div className="welcome">
              <div className="welcome-icon"><Sparkles size={27}/></div>
              <div className="eyebrow">ATP AI ASSISTANT</div>
              <h1>What can I help<br/><em>you with today?</em></h1>
              <p>Ask questions, explore ideas, or get help with coding.</p>
              <div className="suggestions">
                {["Explain an idea simply","Help me debug code","Write a short project plan"].map(s => <button key={s} onClick={() => setPrompt(s)}>{s}<span>↗</span></button>)}
              </div>
              {!signedIn && <div className="signin-hint">Sign in with Puter to start chatting. AI usage follows Puter’s account and usage rules.</div>}
            </div>
          ) : (
            <div className="messages">{messages.map((m, i) => <div className={`message ${m.role}`} key={i}><div className="message-avatar">{m.role === "assistant" ? <Bot size={17}/> : <User size={17}/>}</div><div className="message-body"><div className="message-name">{m.role === "assistant" ? "ATP AI" : "You"}</div><div className="message-content">{m.content}</div></div></div>)}{busy && <div className="message assistant"><div className="message-avatar"><Bot size={17}/></div><div className="message-body"><div className="message-name">ATP AI</div><div className="typing"><i/><i/><i/></div></div></div>}<div ref={bottom}/></div>
          )}
        </section>

        <div className="composer-wrap">
          {error && <div className="error">{error}</div>}
          <div className="composer">
            <textarea value={prompt} onChange={e => setPrompt(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder={signedIn ? "Message ATP AI..." : "Sign in to start chatting..."} rows={1} />
            <button className="send" onClick={sendMessage} disabled={busy || !prompt.trim()} aria-label="Send message">{busy ? <CircleStop size={18}/> : <Send size={18}/>}</button>
          </div>
          <div className="composer-foot"><span>Model: {currentModel}</span><span>AI responses can make mistakes. Check important information.</span></div>
        </div>
      </main>
      {menuOpen && <button className="scrim" onClick={() => setMenuOpen(false)} aria-label="Close menu"/>}
    </div>
  );
}
