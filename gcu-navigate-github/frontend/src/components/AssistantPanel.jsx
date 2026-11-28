import React, { useState } from "react";
import {
  Bot,
  Compass,
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { api } from "../services/api";
import { useVoiceAssistant } from "../hooks/useVoiceAssistant";

const SAMPLE_PROMPTS = [
  "Where is the library?",
  "How can I reach the BHM Block?",
  "Where is the nearest restroom?",
  "Which floor is the Genetics Laboratory on?",
  "Take me to the futsal ground.",
];

export default function AssistantPanel({
  currentLocationId = "",
  onSelectDestination,
  onStartNavigation,
  compact = false,
}) {
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hello! I am the GCU Navigate Assistant, grounded directly in the Garden City University campus dataset. Ask me where a building, lab, restroom, or department is — or tap the mic for a voice command.",
      matches: [],
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [pendingVoiceDest, setPendingVoiceDest] = useState(null);
  const [engineBadge, setEngineBadge] = useState("Dataset Grounded NLU");

  const handleVoiceTranscript = async (transcript) => {
    setMessages((prev) => [...prev, { role: "user", text: `Voice: "${transcript}"` }]);
    try {
      const res = await api.sendVoiceCommand(
        transcript,
        pendingVoiceDest,
        currentLocationId || null
      );

      if (res.action === "confirm_destination" && res.destination_id) {
        setPendingVoiceDest(res.destination_id);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: res.speech_response,
            matches: res.matches || [],
            suggested: res.destination,
          },
        ]);
        voice.speak(res.speech_response);
      } else if (res.action === "start_navigation" && res.destination_id) {
        setPendingVoiceDest(null);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: res.speech_response, matches: [] },
        ]);
        voice.speak(res.speech_response);
        onStartNavigation?.(res.destination_id);
      } else {
        setPendingVoiceDest(null);
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            text: res.assistant_answer || res.speech_response,
            matches: res.matches || [],
          },
        ]);
        voice.speak(res.speech_response);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Voice command failed: ${err.message}`, matches: [] },
      ]);
    }
  };

  const voice = useVoiceAssistant({ onTranscript: handleVoiceTranscript });

  const submitQuery = async (queryText) => {
    const q = queryText.trim();
    if (!q || loading) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setLoading(true);
    try {
      // Also handle yes/no if voice prompt is pending
      if (pendingVoiceDest && /^(yes|yeah|sure|ok|okay|start|confirm)\b/i.test(q)) {
        const dest = pendingVoiceDest;
        setPendingVoiceDest(null);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", text: "Starting navigation to your selected destination.", matches: [] },
        ]);
        onStartNavigation?.(dest);
        return;
      }

      const res = await api.askAssistant(q, currentLocationId || null);
      setEngineBadge(
        res.external_ai_connected ? "Gemini + Campus Dataset" : "Dataset Grounded NLU"
      );

      if (res.intent === "navigate" && res.suggested_destination) {
        setPendingVoiceDest(res.suggested_destination.location_id);
      } else {
        setPendingVoiceDest(null);
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          matches: res.matches || [],
          suggested: res.suggested_destination,
          needsClarification: res.needs_clarification,
        },
      ]);
      if (voice.ttsEnabled) {
        voice.speak(res.answer.replace(/\*\*/g, ""));
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: `Error: ${err.message}`, matches: [] },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gcu-maroon text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">AI & Voice Campus Assistant</h3>
            <p className="text-[11px] text-slate-500">
              Engine: <span className="font-semibold text-gcu-maroon">{engineBadge}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => voice.setTtsEnabled((v) => !v)}
          title={voice.ttsEnabled ? "Mute voice output" : "Enable voice output"}
          className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          {voice.ttsEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          <span>{voice.ttsEnabled ? "Voice On" : "Muted"}</span>
        </button>
      </div>

      {/* Quick Prompts */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-100 bg-slate-50/70 px-4 py-2">
        {SAMPLE_PROMPTS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => submitQuery(p)}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-gcu-maroon/40 hover:text-gcu-maroon"
          >
            {p}
          </button>
        ))}
      </div>

      {/* Messages */}
      <div
        className={`flex-1 space-y-3 overflow-y-auto px-4 py-3 ${
          compact ? "max-h-[300px]" : "h-[400px]"
        }`}
      >
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.role === "user"
                  ? "bg-gcu-maroon text-white"
                  : "border border-slate-200 bg-slate-50 text-slate-800"
              }`}
            >
              <div>{m.text.replace(/\*\*/g, "")}</div>

              {m.matches && m.matches.length > 0 && (
                <div className="mt-2.5 space-y-1.5 border-t border-slate-200/80 pt-2">
                  {m.matches.slice(0, 4).map((loc) => (
                    <div
                      key={loc.location_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5 text-xs shadow-sm"
                    >
                      <div>
                        <span className="font-semibold text-slate-900">{loc.location_name}</span>
                        <span className="ml-1.5 text-slate-500">
                          {[loc.building_block, loc.floor].filter(Boolean).join(" · ") || loc.category}
                        </span>
                        {loc.straight_line_distance_m != null && (
                          <span className="ml-1.5 font-medium text-emerald-700">
                            (~{loc.straight_line_distance_m} m straight-line)
                          </span>
                        )}
                      </div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectDestination?.(loc.location_id)}
                          className="rounded bg-slate-100 px-2 py-1 font-medium text-slate-700 hover:bg-slate-200"
                        >
                          Select
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartNavigation?.(loc.location_id)}
                          className="flex items-center gap-1 rounded bg-gcu-maroon px-2 py-1 font-medium text-white hover:bg-gcu-maroonDark"
                        >
                          <Compass className="h-3 w-3" /> Navigate
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" /> Searching GCU campus dataset...
          </div>
        )}
      </div>

      {/* Voice Status & Error */}
      {(voice.listening || voice.processing || voice.voiceError) && (
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-2 text-xs">
          {voice.listening && (
            <span className="font-semibold text-gcu-maroon">
              Listening for single command... Speak clearly (tap mic again to stop).
            </span>
          )}
          {voice.processing && (
            <span className="font-semibold text-amber-700">Processing voice command...</span>
          )}
          {voice.voiceError && (
            <div className="flex items-center gap-1.5 text-red-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>{voice.voiceError}</span>
            </div>
          )}
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitQuery(input);
        }}
        className="flex items-center gap-2 border-t border-slate-200 p-3"
      >
        <button
          type="button"
          onClick={voice.listening ? voice.stopListening : voice.startListening}
          title={
            voice.recognitionSupported
              ? "Tap to speak a single voice command"
              : "Web SpeechRecognition unavailable in this browser"
          }
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition ${
            voice.listening
              ? "animate-pulse border-red-500 bg-red-600 text-white"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-gcu-maroon hover:text-gcu-maroon"
          }`}
        >
          {voice.listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask e.g. 'Where is the library?' or 'Take me to Futsal Ground'"
          className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-sm outline-none transition focus:border-gcu-maroon"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="flex h-10 items-center gap-1.5 rounded-xl bg-gcu-maroon px-4 text-sm font-semibold text-white transition hover:bg-gcu-maroonDark disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </div>
  );
}
