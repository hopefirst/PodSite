import { useState, useRef, useEffect } from "react";
import {
  Play, Pause, SkipBack, SkipForward, Rss,
  ChevronDown, ChevronUp, Loader2, AlertCircle,
  FileText, Key, X, RefreshCw, MessageSquare
} from "lucide-react";

const RSS_URL = "https://anchor.fm/s/52d4f010/podcast/rss";
const API_URL = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(RSS_URL)}`;
const DG_STORAGE_KEY = "intersection_dg_key";

// ── Utterances config ─────────────────────────────────────────────────────────
// 1. Create a public GitHub repo (e.g. "janedoe/intersection-podcast")
// 2. Install the Utterances app on it: https://github.com/apps/utterances
// 3. Set your repo below — that's it.
const UTTERANCES_REPO = "your-username/your-repo"; // e.g. "janedoe/intersection-podcast"

interface Episode {
  id: string;
  title: string;
  description: string;
  pubDate: string;
  duration: string;
  audioUrl: string;
  thumbnail: string;
  index: number;
}

interface TranscriptParagraph {
  sentences: { text: string }[];
}

function stripHtml(html: string) {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}

function formatDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString("en-US", {
    year: "numeric", month: "long", day: "numeric",
  });
}

function formatDuration(seconds: number) {
  if (!seconds) return "";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function formatTime(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function padNum(n: number) {
  return String(n).padStart(3, "0");
}

// ── Transcript panel ──────────────────────────────────────────────────────────
function TranscriptPanel({
  episode,
  apiKey,
  onRequestKey,
}: {
  episode: Episode;
  apiKey: string;
  onRequestKey: () => void;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [paragraphs, setParagraphs] = useState<TranscriptParagraph[]>([]);
  const [errorMsg, setErrorMsg] = useState("");
  const cacheRef = useRef<Record<string, TranscriptParagraph[]>>({});

  async function generate() {
    if (!apiKey) { onRequestKey(); return; }
    if (cacheRef.current[episode.id]) {
      setParagraphs(cacheRef.current[episode.id]);
      setStatus("done");
      return;
    }
    setStatus("loading");
    setErrorMsg("");
    try {
      const res = await fetch(
        "https://api.deepgram.com/v1/listen?punctuate=true&paragraphs=true&model=nova-2",
        {
          method: "POST",
          headers: {
            Authorization: `Token ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ url: episode.audioUrl }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.err_msg || `Error ${res.status}`);
      }
      const data = await res.json();
      const ps: TranscriptParagraph[] =
        data?.results?.channels?.[0]?.alternatives?.[0]?.paragraphs?.paragraphs ?? [];

      if (ps.length === 0) {
        // Fall back to raw transcript text split into fake paragraphs
        const raw: string =
          data?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
        const chunks = raw.match(/.{1,600}(\s|$)/g) ?? [];
        const fallback: TranscriptParagraph[] = chunks.map((c) => ({
          sentences: [{ text: c.trim() }],
        }));
        cacheRef.current[episode.id] = fallback;
        setParagraphs(fallback);
      } else {
        cacheRef.current[episode.id] = ps;
        setParagraphs(ps);
      }
      setStatus("done");
    } catch (e: any) {
      setErrorMsg(e.message || "Transcription failed.");
      setStatus("error");
    }
  }

  if (status === "idle") {
    return (
      <div className="mt-5 pt-5 border-t border-border flex items-center gap-4">
        <button
          onClick={generate}
          className="flex items-center gap-2 text-xs font-semibold bg-primary text-primary-foreground px-4 py-2 rounded-full hover:opacity-90 transition-opacity"
        >
          <FileText size={13} />
          {apiKey ? "Generate Transcript" : "Set API Key & Transcribe"}
        </button>
        <p className="text-xs text-muted-foreground">
          Powered by Deepgram — transcription may take a minute.
        </p>
      </div>
    );
  }

  if (status === "loading") {
    return (
      <div className="mt-5 pt-5 border-t border-border flex items-center gap-3 text-muted-foreground">
        <Loader2 size={15} className="animate-spin text-primary" />
        <span className="text-sm">Transcribing audio… this may take a minute.</span>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="mt-5 pt-5 border-t border-border">
        <div className="flex items-center gap-2 text-sm text-destructive mb-3">
          <AlertCircle size={14} />
          {errorMsg}
        </div>
        <button
          onClick={generate}
          className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <RefreshCw size={12} /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="mt-5 pt-5 border-t border-border">
      <div className="flex items-center justify-between mb-4">
        <p
          className="text-xs font-mono text-muted-foreground uppercase tracking-widest"
          style={{ fontFamily: "'DM Mono', monospace" }}
        >
          Transcript
        </p>
        <button
          onClick={() => { setStatus("idle"); setParagraphs([]); }}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
        >
          <X size={11} /> Close
        </button>
      </div>
      <div className="space-y-4 max-h-96 overflow-y-auto pr-2 scrollbar-thin">
        {paragraphs.map((p, i) => (
          <p key={i} className="text-sm text-muted-foreground leading-relaxed">
            {p.sentences.map((s) => s.text).join(" ")}
          </p>
        ))}
      </div>
    </div>
  );
}

// ── API key modal ─────────────────────────────────────────────────────────────
function ApiKeyModal({ onSave, onClose }: { onSave: (k: string) => void; onClose: () => void }) {
  const [val, setVal] = useState("");

  function save() {
    const trimmed = val.trim();
    if (!trimmed) return;
    localStorage.setItem(DG_STORAGE_KEY, trimmed);
    onSave(trimmed);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm px-4">
      <div className="bg-card border border-border rounded-sm w-full max-w-md p-8 relative">
        <button onClick={onClose} className="absolute top-4 right-4 text-muted-foreground hover:text-foreground transition-colors">
          <X size={16} />
        </button>
        <div className="flex items-center gap-2 mb-6">
          <Key size={16} className="text-primary" />
          <h2 className="font-bold text-base" style={{ fontFamily: "'Playfair Display', serif" }}>
            Deepgram API Key
          </h2>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed mb-6">
          Transcription is powered by Deepgram. Get a free API key at{" "}
          <a
            href="https://console.deepgram.com/signup"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-2"
          >
            console.deepgram.com
          </a>
          . Your key is saved locally in your browser only.
        </p>
        <input
          type="password"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
          placeholder="Paste your Deepgram API key…"
          className="w-full bg-secondary border border-border rounded-sm px-4 py-3 text-sm font-mono placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors mb-4"
          style={{ fontFamily: "'DM Mono', monospace" }}
          autoFocus
        />
        <button
          onClick={save}
          disabled={!val.trim()}
          className="w-full bg-primary text-primary-foreground text-sm font-semibold py-3 rounded-sm hover:opacity-90 transition-opacity disabled:opacity-40"
        >
          Save &amp; Continue
        </button>
      </div>
    </div>
  );
}

// ── Utterances comments ───────────────────────────────────────────────────────
function UtterancesComments({ episodeId }: { episodeId: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const isConfigured = UTTERANCES_REPO !== "your-username/your-repo";

  useEffect(() => {
    if (!isConfigured) return;
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = "";

    const script = document.createElement("script");
    script.src = "https://utteranc.es/client.js";
    script.setAttribute("repo", UTTERANCES_REPO);
    script.setAttribute("issue-term", episodeId);
    script.setAttribute("label", "podcast-comment");
    script.setAttribute("theme", "github-dark");
    script.crossOrigin = "anonymous";
    script.async = true;
    container.appendChild(script);

    return () => { container.innerHTML = ""; };
  }, [episodeId, isConfigured]);

  return (
    <div className="mt-5 pt-5 border-t border-border">
      <p
        className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-4"
        style={{ fontFamily: "'DM Mono', monospace" }}
      >
        Comments
      </p>
      {isConfigured ? (
        <div ref={containerRef} />
      ) : (
        <div className="border border-dashed border-border rounded-sm p-6">
          <p className="text-sm text-muted-foreground mb-4">
            Comments aren't configured yet. Two quick steps:
          </p>
          <ol className="text-xs text-muted-foreground space-y-2 list-decimal list-inside">
            <li>
              Create a public GitHub repo for your podcast, then install the{" "}
              <a
                href="https://github.com/apps/utterances"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary underline underline-offset-2"
              >
                Utterances GitHub App
              </a>{" "}
              on it — takes about 30 seconds.
            </li>
            <li>
              Set <code className="bg-secondary px-1.5 py-0.5 rounded text-xs font-mono">UTTERANCES_REPO</code> at the top of{" "}
              <code className="bg-secondary px-1.5 py-0.5 rounded text-xs font-mono">App.tsx</code> to{" "}
              <code className="bg-secondary px-1.5 py-0.5 rounded text-xs font-mono">"username/repo"</code>.
            </li>
          </ol>
        </div>
      )}
    </div>
  );
}

// ── Main app ──────────────────────────────────────────────────────────────────
export default function App() {
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [podcastMeta, setPodcastMeta] = useState<{ title: string; image: string; description: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeEpisode, setActiveEpisode] = useState<Episode | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [expandedPanel, setExpandedPanel] = useState<{ id: string; tab: "notes" | "transcript" | "comments" } | null>(null);

  const [apiKey, setApiKey] = useState(() => localStorage.getItem(DG_STORAGE_KEY) ?? "");
  const [showKeyModal, setShowKeyModal] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Fetch RSS
  useEffect(() => {
    fetch(API_URL)
      .then((r) => r.json())
      .then((data) => {
        if (data.status !== "ok") throw new Error("Feed error");
        setPodcastMeta({
          title: data.feed.title,
          image: data.feed.image,
          description: stripHtml(data.feed.description),
        });
        const eps: Episode[] = (data.items as any[]).map((item: any, i: number) => ({
          id: item.guid || item.link || String(i),
          title: item.title,
          description: stripHtml(item.description || item.content || ""),
          pubDate: item.pubDate,
          duration: item.itunes_duration
            ? typeof item.itunes_duration === "number"
              ? formatDuration(item.itunes_duration)
              : item.itunes_duration.includes(":")
              ? item.itunes_duration
              : formatDuration(parseInt(item.itunes_duration))
            : "",
          audioUrl: item.enclosure?.link || "",
          thumbnail: item.thumbnail || data.feed.image || "",
          index: i,
        }));
        setEpisodes(eps);
        if (eps.length > 0) setActiveEpisode(eps[0]);
        setLoading(false);
      })
      .catch(() => {
        setError("Couldn't load episodes. Check your connection and try again.");
        setLoading(false);
      });
  }, []);

  // Audio sync
  useEffect(() => {
    if (!activeEpisode?.audioUrl) return;
    const audio = audioRef.current;
    if (!audio) return;
    audio.src = activeEpisode.audioUrl;
    audio.load();
    setCurrentTime(0);
    setDuration(0);
  }, [activeEpisode]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) audio.play().catch(() => setIsPlaying(false));
    else audio.pause();
  }, [isPlaying]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrentTime(audio.currentTime);
    const onDuration = () => setDuration(audio.duration);
    const onEnded = () => setIsPlaying(false);
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("durationchange", onDuration);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("durationchange", onDuration);
      audio.removeEventListener("ended", onEnded);
    };
  }, []);

  function selectEpisode(ep: Episode) {
    if (activeEpisode?.id === ep.id) {
      setIsPlaying((p) => !p);
    } else {
      setIsPlaying(false);
      setActiveEpisode(ep);
      setTimeout(() => setIsPlaying(true), 100);
    }
  }

  function seek(e: React.MouseEvent<HTMLDivElement>) {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    audio.currentTime = ((e.clientX - rect.left) / rect.width) * duration;
  }

  function skip(secs: number) {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Math.max(0, Math.min(audio.currentTime + secs, duration));
  }

  function togglePanel(id: string, tab: "notes" | "transcript" | "comments") {
    setExpandedPanel((prev) =>
      prev?.id === id && prev.tab === tab ? null : { id, tab }
    );
  }

  function handleKeySaved(k: string) {
    setApiKey(k);
    setShowKeyModal(false);
  }

  const pct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="min-h-screen bg-background text-foreground" style={{ fontFamily: "'Inter', sans-serif" }}>
      <audio ref={audioRef} preload="metadata" />

      {showKeyModal && (
        <ApiKeyModal onSave={handleKeySaved} onClose={() => setShowKeyModal(false)} />
      )}

      {/* Nav */}
      <header className="border-b border-border px-6 md:px-12 py-5 flex items-center justify-between sticky top-0 bg-background/90 backdrop-blur-sm z-40">
        <div className="flex items-center gap-3">
          <span className="text-primary text-lg font-black tracking-tighter" style={{ fontFamily: "'Playfair Display', serif" }}>
            INTERSECTION
          </span>
          <span className="text-muted-foreground text-xs font-mono tracking-widest uppercase" style={{ fontFamily: "'DM Mono', monospace" }}>
            Magazine Podcast
          </span>
        </div>
        <nav className="hidden md:flex items-center gap-8 text-sm text-muted-foreground">
          <a href="#episodes" className="hover:text-foreground transition-colors">Episodes</a>
          <a href="#about" className="hover:text-foreground transition-colors">About</a>
          <a href="#subscribe" className="hover:text-foreground transition-colors">Subscribe</a>
        </nav>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowKeyModal(true)}
            title={apiKey ? "Deepgram key saved" : "Add Deepgram key for transcripts"}
            className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-colors ${
              apiKey
                ? "border-primary/40 text-primary hover:border-primary"
                : "border-border text-muted-foreground hover:border-primary hover:text-primary"
            }`}
          >
            <Key size={11} />
            {apiKey ? "Key saved" : "Add key"}
          </button>
          <a
            href={RSS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 bg-primary text-primary-foreground text-xs font-semibold px-4 py-2 rounded-full hover:opacity-90 transition-opacity"
          >
            <Rss size={12} />
            Subscribe
          </a>
        </div>
      </header>

      {/* Hero */}
      <section className="px-6 md:px-12 pt-20 pb-16 border-b border-border">
        <div className="max-w-5xl mx-auto">
          {loading ? (
            <div className="flex items-center gap-3 text-muted-foreground">
              <Loader2 size={18} className="animate-spin" />
              <span className="text-sm">Loading episodes…</span>
            </div>
          ) : error ? (
            <div className="flex items-center gap-3 text-destructive">
              <AlertCircle size={18} /><span className="text-sm">{error}</span>
            </div>
          ) : activeEpisode ? (
            <div className="grid md:grid-cols-[1fr_auto] gap-12 items-end">
              <div>
                <p className="text-primary text-xs font-mono tracking-widest uppercase mb-6" style={{ fontFamily: "'DM Mono', monospace" }}>
                  Now Playing — Ep. {padNum(episodes.length - activeEpisode.index)}
                </p>
                <h1 className="text-4xl md:text-6xl font-black leading-none tracking-tight mb-6" style={{ fontFamily: "'Playfair Display', serif" }}>
                  {activeEpisode.title}
                </h1>
                <div className="flex items-center gap-4 mb-6 text-muted-foreground text-xs font-mono" style={{ fontFamily: "'DM Mono', monospace" }}>
                  <span>{formatDate(activeEpisode.pubDate)}</span>
                  {activeEpisode.duration && <><span className="w-px h-4 bg-border" /><span>{activeEpisode.duration}</span></>}
                </div>
                <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl line-clamp-4">
                  {activeEpisode.description}
                </p>
              </div>
              {podcastMeta?.image && (
                <div className="hidden md:block w-48 h-48 rounded-sm overflow-hidden flex-shrink-0 bg-secondary">
                  <img src={podcastMeta.image} alt="Podcast cover" className="w-full h-full object-cover" />
                </div>
              )}
            </div>
          ) : null}
        </div>
      </section>

      {/* Player */}
      {activeEpisode && (
        <section className="bg-card border-b border-border px-6 md:px-12 py-6">
          <div className="max-w-5xl mx-auto flex items-center gap-6">
            <div className="flex items-center gap-3">
              <button onClick={() => skip(-30)} className="text-muted-foreground hover:text-foreground transition-colors" aria-label="Back 30s">
                <SkipBack size={18} />
              </button>
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className="w-11 h-11 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:opacity-90 transition-opacity flex-shrink-0"
              >
                {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" className="ml-0.5" />}
              </button>
              <button onClick={() => skip(30)} className="text-muted-foreground hover:text-foreground transition-colors" aria-label="Forward 30s">
                <SkipForward size={18} />
              </button>
            </div>
            <div className="flex-1 flex items-center gap-3">
              <span className="text-xs text-muted-foreground w-12 text-right flex-shrink-0" style={{ fontFamily: "'DM Mono', monospace" }}>
                {formatTime(currentTime)}
              </span>
              <div className="flex-1 h-1 bg-secondary rounded-full relative cursor-pointer group" onClick={seek}>
                <div className="h-full bg-primary rounded-full relative" style={{ width: `${pct}%` }}>
                  <span className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-primary opacity-0 group-hover:opacity-100 transition-opacity -mr-1.5" />
                </div>
              </div>
              <span className="text-xs text-muted-foreground w-12 flex-shrink-0" style={{ fontFamily: "'DM Mono', monospace" }}>
                {duration ? formatTime(duration) : activeEpisode.duration}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* Episodes */}
      <section id="episodes" className="px-6 md:px-12 py-16">
        <div className="max-w-5xl mx-auto">
          <div className="flex items-baseline justify-between mb-10">
            <h2 className="text-2xl font-bold" style={{ fontFamily: "'Playfair Display', serif" }}>
              All Episodes
            </h2>
            {!loading && !error && (
              <span className="text-xs text-muted-foreground font-mono" style={{ fontFamily: "'DM Mono', monospace" }}>
                {episodes.length} episodes
              </span>
            )}
          </div>

          {loading ? (
            <div className="space-y-0">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="border-t border-border py-8 animate-pulse">
                  <div className="h-4 bg-secondary rounded w-3/4 mb-3" />
                  <div className="h-3 bg-secondary rounded w-full" />
                </div>
              ))}
              <div className="border-t border-border" />
            </div>
          ) : error ? (
            <div className="border-t border-border py-12 text-center text-muted-foreground text-sm">{error}</div>
          ) : (
            <div className="space-y-0">
              {episodes.map((ep) => {
                const isActive = activeEpisode?.id === ep.id;
                const epNum = padNum(episodes.length - ep.index);
                const notesOpen = expandedPanel?.id === ep.id && expandedPanel.tab === "notes";
                const transcriptOpen = expandedPanel?.id === ep.id && expandedPanel.tab === "transcript";
                const commentsOpen = expandedPanel?.id === ep.id && expandedPanel.tab === "comments";

                return (
                  <article key={ep.id} className={`border-t border-border transition-colors ${isActive ? "bg-card" : "hover:bg-card/50"}`}>
                    <div className="py-6 grid grid-cols-[auto_1fr_auto] gap-4 md:gap-8 items-start">
                      {/* Number + play */}
                      <div className="flex flex-col items-center gap-2 pt-0.5 w-12">
                        <span className="text-xs text-muted-foreground font-mono" style={{ fontFamily: "'DM Mono', monospace" }}>
                          {epNum}
                        </span>
                        <button
                          onClick={() => selectEpisode(ep)}
                          className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${
                            isActive
                              ? "bg-primary text-primary-foreground"
                              : "border border-border text-muted-foreground hover:border-primary hover:text-primary"
                          }`}
                        >
                          {isActive && isPlaying
                            ? <Pause size={12} fill="currentColor" />
                            : <Play size={12} fill="currentColor" className="ml-0.5" />}
                        </button>
                      </div>

                      {/* Content */}
                      <div>
                        <h3
                          className={`font-bold text-lg leading-tight cursor-pointer hover:text-primary transition-colors mb-2 ${isActive ? "text-primary" : ""}`}
                          style={{ fontFamily: "'Playfair Display', serif" }}
                          onClick={() => selectEpisode(ep)}
                        >
                          {ep.title}
                        </h3>
                        <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2">
                          {ep.description}
                        </p>

                        {/* Notes panel */}
                        {notesOpen && (
                          <div className="mt-5 pt-5 border-t border-border">
                            <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3" style={{ fontFamily: "'DM Mono', monospace" }}>
                              Episode Notes
                            </p>
                            <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                              {ep.description}
                            </p>
                          </div>
                        )}

                        {/* Transcript panel */}
                        {transcriptOpen && (
                          <TranscriptPanel
                            episode={ep}
                            apiKey={apiKey}
                            onRequestKey={() => setShowKeyModal(true)}
                          />
                        )}

                        {/* Comments panel */}
                        {commentsOpen && (
                          <UtterancesComments episodeId={ep.id} />
                        )}
                      </div>

                      {/* Meta + tab buttons */}
                      <div className="flex flex-col items-end gap-3 pt-0.5">
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground font-mono" style={{ fontFamily: "'DM Mono', monospace" }}>
                            {formatDate(ep.pubDate)}
                          </p>
                          {ep.duration && (
                            <p className="text-xs text-muted-foreground font-mono" style={{ fontFamily: "'DM Mono', monospace" }}>
                              {ep.duration}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-3 flex-wrap justify-end">
                          <button
                            onClick={() => togglePanel(ep.id, "notes")}
                            className={`flex items-center gap-1 text-xs transition-colors ${notesOpen ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                          >
                            Notes {notesOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                          <span className="text-border text-xs">|</span>
                          <button
                            onClick={() => togglePanel(ep.id, "transcript")}
                            className={`flex items-center gap-1 text-xs transition-colors ${transcriptOpen ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                          >
                            <FileText size={11} />
                            Transcript {transcriptOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                          <span className="text-border text-xs">|</span>
                          <button
                            onClick={() => togglePanel(ep.id, "comments")}
                            className={`flex items-center gap-1 text-xs transition-colors ${commentsOpen ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                          >
                            <MessageSquare size={11} />
                            Comments {commentsOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
              <div className="border-t border-border" />
            </div>
          )}
        </div>
      </section>

      {/* About */}
      <section id="about" className="border-t border-border px-6 md:px-12 py-20 bg-card">
        <div className="max-w-5xl mx-auto grid md:grid-cols-[1fr_1fr] gap-16 items-start">
          <div>
            <p className="text-primary text-xs font-mono tracking-widest uppercase mb-4" style={{ fontFamily: "'DM Mono', monospace" }}>
              About the Show
            </p>
            <h2 className="text-3xl md:text-4xl font-black leading-tight mb-6" style={{ fontFamily: "'Playfair Display', serif" }}>
              {podcastMeta?.title || "Intersection Magazine Podcast"}
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {podcastMeta?.description || "Long-form conversations exploring ideas at the intersection of culture, technology, and society."}
            </p>
          </div>
          <div id="subscribe">
            <p className="text-primary text-xs font-mono tracking-widest uppercase mb-4" style={{ fontFamily: "'DM Mono', monospace" }}>
              Subscribe
            </p>
            <div className="space-y-3">
              {[
                { name: "Apple Podcasts", detail: "iOS & macOS", href: "#" },
                { name: "Spotify", detail: "All platforms", href: "#" },
                { name: "Overcast", detail: "iOS", href: "#" },
                { name: "Pocket Casts", detail: "All platforms", href: "#" },
                { name: "RSS Feed", detail: "Any podcatcher", href: RSS_URL },
              ].map((p) => (
                <a
                  key={p.name}
                  href={p.href}
                  target={p.href !== "#" ? "_blank" : undefined}
                  rel="noopener noreferrer"
                  className="flex items-center justify-between border border-border px-5 py-4 rounded-sm hover:border-primary hover:bg-background transition-all group"
                >
                  <span className="text-sm font-medium group-hover:text-primary transition-colors">{p.name}</span>
                  <span className="text-xs text-muted-foreground font-mono" style={{ fontFamily: "'DM Mono', monospace" }}>
                    {p.detail}
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border px-6 md:px-12 py-8 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-foreground text-base font-black tracking-tighter" style={{ fontFamily: "'Playfair Display', serif" }}>
            INTERSECTION
          </span>
          <span className="text-muted-foreground text-xs font-mono tracking-widest" style={{ fontFamily: "'DM Mono', monospace" }}>
            Magazine Podcast
          </span>
        </div>
        <p className="text-xs text-muted-foreground font-mono" style={{ fontFamily: "'DM Mono', monospace" }}>
          © {new Date().getFullYear()} Intersection Magazine Podcast.
        </p>
        <a href={RSS_URL} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-primary transition-colors">
          <Rss size={16} />
        </a>
      </footer>
    </div>
  );
}
