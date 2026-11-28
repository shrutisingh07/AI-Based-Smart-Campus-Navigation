import re
from typing import Any, Optional
from sqlalchemy.orm import Session

from app.algorithms.graph import haversine_meters
from app.config import GEMINI_API_KEY
from app.models.models import CampusLocation
from app.services.dataset_service import serialize_location

STOP_WORDS = {
    "where", "is", "the", "a", "an", "to", "in", "on", "at", "of", "for", "how",
    "can", "i", "reach", "get", "go", "take", "me", "navigate", "find", "locate",
    "which", "floor", "block", "room", "building", "nearest", "closest", "nearby",
    "please", "tell", "show", "directions", "way", "campus", "gcu", "do", "you",
    "know", "about", "what", "are", "there",
}

SYNONYM_MAP = {
    "cs": ["computer science"],
    "cse": ["computer science"],
    "it": ["it department", "information technology"],
    "washroom": ["washroom", "restroom", "toilet", "bathroom"],
    "restroom": ["washroom", "restroom"],
    "toilet": ["washroom", "restroom"],
    "bathroom": ["washroom", "restroom"],
    "canteen": ["food court", "dining hall", "restaurant"],
    "food": ["food court", "dining hall", "restaurant"],
    "cafeteria": ["food court", "dining hall"],
    "bank": ["atm", "federal bank"],
    "atm": ["atm", "federal bank"],
    "vc": ["vice chancellor"],
    "coe": ["controller of examination"],
    "biotech": ["biotechnology"],
    "physio": ["physiotherapy", "physiocare"],
    "hostel": ["hostel"],
    "sports": ["futsal", "basketball", "cricket", "volleyball", "badminton", "sports", "gym"],
}


def _tokenize(text: str) -> list[str]:
    cleaned = re.sub(r"[^a-z0-9\s]", " ", text.lower())
    tokens = [t for t in cleaned.split() if t and t not in STOP_WORDS]
    expanded: list[str] = list(tokens)
    for t in tokens:
        if t in SYNONYM_MAP:
            for phrase in SYNONYM_MAP[t]:
                expanded.extend(phrase.split())
    return list(dict.fromkeys(expanded))


def _score_location(loc: CampusLocation, raw_query: str, tokens: list[str]) -> float:
    q = raw_query.lower().strip()
    name = (loc.location_name or "").lower()
    cat = (loc.category or "").lower()
    sub = (loc.subcategory or "").lower()
    block = (loc.building_block or "").lower()
    notes = (loc.notes or "").lower()
    full_blob = f"{name} {cat} {sub} {block} {notes}"

    score = 0.0
    # Direct phrase containment in location name
    stripped_q = " ".join(w for w in re.sub(r"[^a-z0-9\s]", " ", q).split() if w not in STOP_WORDS)
    if stripped_q and stripped_q in name:
        score += 12.0
    if stripped_q and name == stripped_q:
        score += 2.0

    for tok in tokens:
        if tok in name:
            score += 4.5
        elif tok in sub or tok in cat:
            score += 2.5
        elif tok in block:
            score += 2.0
        elif tok in full_blob:
            score += 1.0

    # Extra boost if query asks for washroom/restroom and category is Restroom
    if any(w in q for w in ("restroom", "washroom", "toilet", "bathroom")) and "restroom" in cat:
        score += 5.0
    if "library" in q and "library" in name:
        score += 5.0
    return score


def query_campus_assistant(
    db: Session,
    query: str,
    current_location_id: Optional[str] = None,
) -> dict[str, Any]:
    q_clean = query.strip()
    q_lower = q_clean.lower()
    locations = db.query(CampusLocation).all()

    nav_triggers = ("take me to", "navigate to", "how can i reach", "how to reach", "directions to", "go to", "route to")
    wants_navigation = any(t in q_lower for t in nav_triggers)
    wants_floor = "floor" in q_lower or "which room" in q_lower or "room number" in q_lower
    wants_nearest = "nearest" in q_lower or "closest" in q_lower or "nearby" in q_lower

    tokens = _tokenize(q_clean)
    scored: list[tuple[float, CampusLocation]] = []
    for loc in locations:
        sc = _score_location(loc, q_clean, tokens)
        if sc > 0:
            scored.append((sc, loc))

    scored.sort(key=lambda x: (-x[0], x[1].location_name))

    # Nearest facility handling when current_location_id has coordinates
    origin = None
    if current_location_id:
        origin = db.query(CampusLocation).filter(CampusLocation.location_id == current_location_id).first()

    if wants_nearest and origin and origin.latitude is not None and origin.longitude is not None and scored:
        with_dist = []
        for sc, loc in scored:
            if loc.latitude is not None and loc.longitude is not None and loc.location_id != origin.location_id:
                d = haversine_meters(origin.latitude, origin.longitude, loc.latitude, loc.longitude)
                with_dist.append((d, sc, loc))
        if with_dist:
            with_dist.sort(key=lambda x: (x[0], -x[1]))
            top_d, _, top_loc = with_dist[0]
            matches = [
                {**serialize_location(loc), "straight_line_distance_m": round(d, 1)}
                for d, _, loc in with_dist[:5]
            ]
            answer = (
                f"Based on your selected starting point ({origin.location_name}), the closest matching facility "
                f"by GPS proximity is **{top_loc.location_name}** (approx. {top_d:.1f} m straight-line; "
                "note that actual walking route distance depends on verified pedestrian paths)."
            )
            return _finalize_response(
                query=q_clean,
                answer=answer,
                intent="navigate" if wants_navigation else "nearest",
                needs_clarification=len(matches) > 1,
                matches=matches,
                suggested_destination=matches[0],
            )

    if not scored:
        return _finalize_response(
            query=q_clean,
            answer=(
                f"I could not find any Garden City University campus location matching \"{q_clean}\" "
                "in the verified campus dataset. Try searching by building block (e.g., Crystal Block, "
                "West Block, BHM Block, PG Block), laboratory, department, library, or restroom."
            ),
            intent="not_found",
            needs_clarification=False,
            matches=[],
            suggested_destination=None,
        )

    top_score = scored[0][0]
    top_matches = [loc for sc, loc in scored if sc >= max(3.0, top_score * 0.72)][:6]
    if not top_matches:
        top_matches = [scored[0][1]]

    serialized = [serialize_location(loc) for loc in top_matches]

    if len(top_matches) == 1 or (top_score - (scored[1][0] if len(scored) > 1 else 0)) >= 4.0:
        primary = top_matches[0]
        primary_ser = serialized[0]
        details = []
        if primary.building_block:
            details.append(f"Building/Block: {primary.building_block}")
        if primary.floor:
            details.append(f"Floor: {primary.floor}")
        if primary.room_number:
            details.append(f"Room: {primary.room_number}")
        if primary.signboard_no is not None:
            details.append(f"Campus Signboard #{primary.signboard_no}")

        detail_str = f" ({', '.join(details)})" if details else ""
        coord_str = (
            f"GPS coordinates ({primary.latitude:.5f}, {primary.longitude:.5f}) are available [{primary.coordinate_status}]."
            if primary.latitude is not None and primary.longitude is not None
            else "Exact GPS coordinates are currently marked as Coordinate pending in the campus dataset."
        )

        if wants_floor:
            floor_text = primary.floor if primary.floor else "not specified in the current dataset"
            block_text = primary.building_block if primary.building_block else "building not specified"
            answer = (
                f"**{primary.location_name}** is recorded under **{block_text}**, floor: **{floor_text}**"
                + (f", room(s): **{primary.room_number}**." if primary.room_number else ".")
                + f" {coord_str}"
            )
        elif wants_navigation:
            answer = (
                f"I found **{primary.location_name}**{detail_str}. {coord_str} "
                "Would you like me to set it as your destination and calculate a route?"
            )
        else:
            answer = (
                f"**{primary.location_name}** is in category **{primary.category}**{detail_str}. {coord_str}"
            )

        return _finalize_response(
            query=q_clean,
            answer=answer,
            intent="navigate" if wants_navigation else "info",
            needs_clarification=False,
            matches=serialized,
            suggested_destination=primary_ser,
        )

    # Multiple plausible matches -> ask clarification honestly
    names_list = ", ".join(
        f"{m['location_name']}" + (f" ({m['building_block']})" if m['building_block'] else "")
        for m in serialized[:4]
    )
    answer = (
        f"I found multiple matching locations in the GCU dataset: {names_list}. "
        "Please select which one you meant so I can show its details or start navigation."
    )
    return _finalize_response(
        query=q_clean,
        answer=answer,
        intent="clarify",
        needs_clarification=True,
        matches=serialized,
        suggested_destination=None,
    )


def _finalize_response(
    query: str,
    answer: str,
    intent: str,
    needs_clarification: bool,
    matches: list[dict[str, Any]],
    suggested_destination: Optional[dict[str, Any]],
) -> dict[str, Any]:
    engine = "dataset-nlu"
    external_ai_connected = False

    # Optional grounded Gemini enhancement ONLY if GEMINI_API_KEY is explicitly configured
    if GEMINI_API_KEY and matches:
        try:
            import google.generativeai as genai  # type: ignore

            genai.configure(api_key=GEMINI_API_KEY)
            model = genai.GenerativeModel("gemini-1.5-flash")
            context_lines = [
                f"- {m['location_id']}: {m['location_name']} | Category={m['category']} | Block={m['building_block']} | Floor={m['floor']} | Room={m['room_number']} | Coords=({m['latitude']}, {m['longitude']}) | Status={m['coordinate_status']}"
                for m in matches[:5]
            ]
            prompt = (
                "You are GCU Navigate, the campus assistant for Garden City University, Bengaluru. "
                "Answer ONLY using these verified dataset rows. Never invent coordinates, floors, or rooms.\n"
                + "\n".join(context_lines)
                + f"\nUser question: {query}"
            )
            resp = model.generate_content(prompt)
            if resp and getattr(resp, "text", None):
                answer = resp.text.strip()
                engine = "gemini-grounded"
                external_ai_connected = True
        except Exception:
            # Clean fallback to dataset-nlu without pretending external AI succeeded
            engine = "dataset-nlu"
            external_ai_connected = False

    return {
        "query": query,
        "answer": answer,
        "intent": intent,
        "needs_clarification": needs_clarification,
        "matches": matches,
        "suggested_destination": suggested_destination,
        "engine": engine,
        "external_ai_connected": external_ai_connected,
    }
