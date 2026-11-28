from typing import Optional
from sqlalchemy.orm import Session
from app.assistant.campus_assistant import query_campus_assistant


AFFIRMATIVE_WORDS = {"yes", "yeah", "yep", "sure", "ok", "okay", "start", "confirm", "go ahead", "please do", "navigate"}
NEGATIVE_WORDS = {"no", "nope", "cancel", "stop", "nevermind", "never mind"}


def process_voice_transcript(
    db: Session,
    transcript: str,
    pending_destination_id: Optional[str] = None,
    current_location_id: Optional[str] = None,
) -> dict:
    cleaned = transcript.strip().lower()

    if pending_destination_id:
        if any(w == cleaned or cleaned.startswith(w + " ") or (" " + w) in cleaned for w in AFFIRMATIVE_WORDS):
            return {
                "action": "start_navigation",
                "destination_id": pending_destination_id,
                "speech_response": "Starting campus navigation now.",
                "needs_confirmation": False,
            }
        if any(w == cleaned or cleaned.startswith(w + " ") for w in NEGATIVE_WORDS):
            return {
                "action": "cancelled",
                "destination_id": None,
                "speech_response": "Okay, navigation cancelled. Ask anytime if you need another location.",
                "needs_confirmation": False,
            }

    result = query_campus_assistant(db, transcript, current_location_id=current_location_id)
    suggested = result.get("suggested_destination")

    if suggested and not result.get("needs_clarification"):
        return {
            "action": "confirm_destination",
            "destination_id": suggested["location_id"],
            "destination": suggested,
            "matches": result["matches"],
            "speech_response": (
                f"I found {suggested['location_name']}. Would you like to start navigation?"
            ),
            "assistant_answer": result["answer"],
            "needs_confirmation": True,
        }

    return {
        "action": "clarify" if result.get("needs_clarification") else "info",
        "destination_id": None,
        "matches": result["matches"],
        "speech_response": result["answer"].replace("**", ""),
        "assistant_answer": result["answer"],
        "needs_confirmation": False,
    }
