import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Browser Web Speech API hook supporting single-turn push-to-talk SpeechRecognition
 * and SpeechSynthesis TTS output. Never claims continuous background listening.
 */
export function useVoiceAssistant({ onTranscript }) {
  const SpeechRecognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const speechSynthesisSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [voiceError, setVoiceError] = useState("");
  const [lastTranscript, setLastTranscript] = useState("");
  const recognitionRef = useRef(null);

  const speak = useCallback(
    (text) => {
      if (!ttsEnabled || !speechSynthesisSupported || !text) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "en-IN";
        utter.rate = 1.0;
        window.speechSynthesis.speak(utter);
      } catch {
        // Gracefully ignore synthesis errors
      }
    },
    [ttsEnabled, speechSynthesisSupported]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    setVoiceError("");
    if (!SpeechRecognition) {
      setVoiceError(
        "Speech recognition is not supported in this browser. Please use the text input below (supported in Chrome/Edge)."
      );
      return;
    }
    try {
      const recognition = new SpeechRecognition();
      recognition.lang = "en-IN";
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setListening(true);
        setVoiceError("");
      };

      recognition.onresult = async (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        setLastTranscript(transcript);
        setListening(false);
        if (transcript && onTranscript) {
          setProcessing(true);
          try {
            await onTranscript(transcript);
          } finally {
            setProcessing(false);
          }
        }
      };

      recognition.onerror = (event) => {
        setListening(false);
        setProcessing(false);
        const errCode = event?.error || "unknown";
        if (errCode === "not-allowed" || errCode === "service-not-allowed") {
          setVoiceError("Microphone permission was denied. Allow mic access in browser settings or use text input.");
        } else if (errCode === "no-speech") {
          setVoiceError("No speech detected. Tap the microphone and speak clearly.");
        } else if (errCode === "audio-capture") {
          setVoiceError("No microphone device detected on this system.");
        } else {
          setVoiceError(`Voice recognition error (${errCode}). Use text input as an alternative.`);
        }
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      setListening(false);
      setVoiceError(err?.message || "Failed to start microphone recognition.");
    }
  }, [SpeechRecognition, onTranscript]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (speechSynthesisSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [speechSynthesisSupported]);

  return {
    recognitionSupported: Boolean(SpeechRecognition),
    speechSynthesisSupported,
    listening,
    processing,
    ttsEnabled,
    setTtsEnabled,
    voiceError,
    setVoiceError,
    lastTranscript,
    startListening,
    stopListening,
    speak,
  };
}
