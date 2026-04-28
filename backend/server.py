from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import json
import logging
import asyncio
from datetime import datetime, timezone
from typing import List, Optional, Literal, Any, Dict

from fastapi import FastAPI, APIRouter, HTTPException, Request, Depends
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field

from auth_utils import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user_from_token,
)
from llm_service import build_tutor_system_message, call_claude, call_gpt
import moodle_service as mdl

# --- DB ---
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger(__name__)


# --- Models ---
class MoodleLoginInput(BaseModel):
    username: str
    password: str


class MoodleTokenLoginInput(BaseModel):
    token: str = Field(min_length=10)


class LocalLoginInput(BaseModel):
    email: str
    password: str


class AuthResponse(BaseModel):
    user: dict
    token: str


class ConversationCreate(BaseModel):
    title: Optional[str] = "New Conversation"
    level: str = "all"
    subject: str = "General"
    moodle_course_id: Optional[int] = None


class SendMessageInput(BaseModel):
    conversation_id: str
    content: str
    model: Literal["claude", "gpt"] = "claude"
    level: str = "all"
    subject: str = "General"
    moodle_course_id: Optional[int] = None
    use_moodle_context: bool = False


class CompareInput(BaseModel):
    content: str
    level: str = "all"
    subject: str = "General"
    moodle_course_id: Optional[int] = None
    use_moodle_context: bool = False


class QuizGenerateInput(BaseModel):
    topic: str = Field(min_length=1)
    level: str = "all"
    subject: str = "General"
    num_questions: int = Field(default=5, ge=1, le=10)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    model: Literal["claude", "gpt"] = "gpt"
    moodle_course_id: Optional[int] = None


# --- Dependency ---
async def get_current_user(request: Request):
    return await get_current_user_from_token(request, db)


def _public_user(u: dict) -> dict:
    return {k: v for k, v in u.items() if k not in ("_id", "password_hash", "moodle_token", "moodle_private_token")}


# --- Startup ---
@app.on_event("startup")
async def on_startup():
    # Indexes (idempotent; ignore conflicts with pre-existing indexes)
    for idx_call in (
        lambda: db.users.create_index("email", unique=True, sparse=True),
        lambda: db.users.create_index(
            [("moodle_userid", 1), ("moodle_site", 1)], unique=True, sparse=True
        ),
        lambda: db.conversations.create_index([("user_id", 1), ("updated_at", -1)]),
        lambda: db.messages.create_index([("conversation_id", 1), ("created_at", 1)]),
    ):
        try:
            await idx_call()
        except Exception as e:
            logger.warning(f"Index create skipped: {e}")

    # Seed local admin (still useful as a fallback)
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@example.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": admin_email,
            "name": "Admin",
            "password_hash": hash_password(admin_password),
            "role": "admin",
            "auth_provider": "local",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


# ========================= AUTH =========================
@api_router.post("/auth/moodle-login", response_model=AuthResponse)
async def moodle_login(payload: MoodleLoginInput):
    """Authenticate against Moodle and mint a StuMan JWT."""
    try:
        tok = await mdl.get_token(payload.username, payload.password)
    except mdl.MoodleUnreachable as e:
        raise HTTPException(status_code=503, detail=str(e))
    except mdl.MoodleError as e:
        raise HTTPException(status_code=401, detail=f"Moodle login failed: {str(e)}")

    moodle_token = tok["token"]
    try:
        site_info = await mdl.get_site_info(moodle_token)
    except mdl.MoodleUnreachable as e:
        raise HTTPException(status_code=503, detail=str(e))
    except mdl.MoodleError as e:
        raise HTTPException(status_code=500, detail=f"Could not fetch Moodle site info: {str(e)}")

    moodle_userid = site_info.get("userid")
    fullname = site_info.get("fullname") or payload.username
    email = site_info.get("useremail") or f"{payload.username}@moodle.local"
    site = site_info.get("siteurl") or os.environ.get("MOODLE_URL", "")

    user = await db.users.find_one({"moodle_userid": moodle_userid, "moodle_site": site})
    now = datetime.now(timezone.utc).isoformat()

    if user:
        await db.users.update_one(
            {"id": user["id"]},
            {"$set": {
                "moodle_token": moodle_token,
                "name": fullname,
                "email": email.lower(),
                "last_login_at": now,
            }},
        )
        user = await db.users.find_one({"id": user["id"]})
    else:
        user = {
            "id": str(uuid.uuid4()),
            "email": email.lower(),
            "name": fullname,
            "role": "user",
            "auth_provider": "moodle",
            "moodle_userid": moodle_userid,
            "moodle_username": payload.username,
            "moodle_site": site,
            "moodle_token": moodle_token,
            "moodle_fullname": fullname,
            "created_at": now,
            "last_login_at": now,
        }
        try:
            await db.users.insert_one(user)
        except Exception:
            # collision on email - fall back to upsert
            await db.users.update_one(
                {"email": email.lower()},
                {"$set": {k: v for k, v in user.items() if k != "id"}},
                upsert=True,
            )
            user = await db.users.find_one({"email": email.lower()})

    jwt_token = create_access_token(user["id"], user.get("email", ""))
    return {"user": _public_user(user), "token": jwt_token}


@api_router.post("/auth/moodle-token", response_model=AuthResponse)
async def moodle_token_login(payload: MoodleTokenLoginInput):
    """Authenticate with an existing Moodle Web Services token (paste-in flow)."""
    moodle_token = payload.token.strip()
    try:
        site_info = await mdl.get_site_info(moodle_token)
    except mdl.MoodleUnreachable as e:
        raise HTTPException(status_code=503, detail=str(e))
    except mdl.MoodleError as e:
        raise HTTPException(status_code=401, detail=f"Invalid Moodle token: {str(e)}")
    if not site_info.get("userid"):
        raise HTTPException(status_code=401, detail="Moodle token did not return a valid user")

    moodle_userid = site_info.get("userid")
    fullname = site_info.get("fullname") or site_info.get("username") or "Moodle User"
    username = site_info.get("username") or "moodle_user"
    email = site_info.get("useremail") or f"{username}@moodle.local"
    site = site_info.get("siteurl") or os.environ.get("MOODLE_URL", "")
    now = datetime.now(timezone.utc).isoformat()

    user = await db.users.find_one({"moodle_userid": moodle_userid, "moodle_site": site})
    if user:
        await db.users.update_one(
            {"id": user["id"]},
            {"$set": {
                "moodle_token": moodle_token,
                "name": fullname,
                "email": email.lower(),
                "last_login_at": now,
            }},
        )
        user = await db.users.find_one({"id": user["id"]})
    else:
        user = {
            "id": str(uuid.uuid4()),
            "email": email.lower(),
            "name": fullname,
            "role": "user",
            "auth_provider": "moodle_token",
            "moodle_userid": moodle_userid,
            "moodle_username": username,
            "moodle_site": site,
            "moodle_token": moodle_token,
            "moodle_fullname": fullname,
            "created_at": now,
            "last_login_at": now,
        }
        try:
            await db.users.insert_one(user)
        except Exception:
            await db.users.update_one(
                {"email": email.lower()},
                {"$set": {k: v for k, v in user.items() if k != "id"}},
                upsert=True,
            )
            user = await db.users.find_one({"email": email.lower()})

    jwt_token = create_access_token(user["id"], user.get("email", ""))
    return {"user": _public_user(user), "token": jwt_token}


@api_router.post("/auth/login", response_model=AuthResponse)
async def local_login(payload: LocalLoginInput):
    """Local fallback login (e.g. admin@example.com / admin123)."""
    email = payload.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash") or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token(user["id"], email)
    return {"user": _public_user(user), "token": token}


@api_router.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return _public_user(user)


@api_router.post("/auth/logout")
async def logout():
    return {"ok": True}


# Helper: fetch full user doc including moodle_token
async def _full_user(user_id: str) -> dict:
    u = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not u:
        raise HTTPException(status_code=401, detail="User not found")
    return u


def _require_moodle(u: dict) -> str:
    tok = u.get("moodle_token")
    if not tok:
        raise HTTPException(status_code=400, detail="Not connected to Moodle. Please log in with Moodle.")
    return tok


# ========================= MOODLE =========================
@api_router.get("/moodle/courses")
async def moodle_courses(user=Depends(get_current_user)):
    full = await _full_user(user["id"])
    token = _require_moodle(full)
    try:
        courses = await mdl.get_user_courses(token, full["moodle_userid"])
    except mdl.MoodleError as e:
        raise HTTPException(status_code=502, detail=str(e))
    # slim down
    slim = [
        {
            "id": c.get("id"),
            "fullname": c.get("fullname"),
            "shortname": c.get("shortname"),
            "summary": (c.get("summary") or "")[:500],
            "progress": c.get("progress"),
            "category": c.get("category"),
            "enddate": c.get("enddate"),
            "startdate": c.get("startdate"),
        }
        for c in courses
    ]
    return {"courses": slim}


@api_router.get("/moodle/course/{course_id}/contents")
async def moodle_course_contents(course_id: int, user=Depends(get_current_user)):
    full = await _full_user(user["id"])
    token = _require_moodle(full)
    try:
        contents = await mdl.get_course_contents(token, course_id)
    except mdl.MoodleError as e:
        raise HTTPException(status_code=502, detail=str(e))
    # slim: sections with module names only
    slim = []
    for section in contents:
        slim.append({
            "id": section.get("id"),
            "name": section.get("name"),
            "summary": (section.get("summary") or "")[:300],
            "modules": [
                {
                    "id": m.get("id"),
                    "name": m.get("name"),
                    "modname": m.get("modname"),
                    "description": (m.get("description") or "")[:300],
                }
                for m in (section.get("modules") or [])
            ],
        })
    return {"sections": slim}


@api_router.get("/moodle/course/{course_id}/grades")
async def moodle_course_grades(course_id: int, user=Depends(get_current_user)):
    full = await _full_user(user["id"])
    token = _require_moodle(full)
    try:
        grade_items = await mdl.get_grade_items(token, course_id, full["moodle_userid"])
    except mdl.MoodleError as e:
        raise HTTPException(status_code=502, detail=str(e))
    summary = mdl.summarize_grade_items(grade_items)
    return {"grades": summary}


@api_router.get("/moodle/upcoming")
async def moodle_upcoming(user=Depends(get_current_user)):
    full = await _full_user(user["id"])
    token = _require_moodle(full)
    try:
        data = await mdl.get_upcoming_events(token)
    except mdl.MoodleError as e:
        raise HTTPException(status_code=502, detail=str(e))
    events = (data or {}).get("events") or []
    slim = [
        {
            "id": e.get("id"),
            "name": e.get("name"),
            "description": (e.get("description") or "")[:300],
            "timestart": e.get("timestart"),
            "timeduration": e.get("timeduration"),
            "course": (e.get("course") or {}).get("fullname"),
            "course_id": (e.get("course") or {}).get("id"),
            "modulename": e.get("modulename"),
            "url": e.get("url"),
        }
        for e in events
    ]
    return {"events": slim}


@api_router.get("/moodle/dashboard")
async def moodle_dashboard(user=Depends(get_current_user)):
    """Aggregate: courses + upcoming events + overall grade snapshot per course."""
    full = await _full_user(user["id"])
    token = _require_moodle(full)
    try:
        courses_task = mdl.get_user_courses(token, full["moodle_userid"])
        upcoming_task = mdl.get_upcoming_events(token)
        courses, upcoming = await asyncio.gather(courses_task, upcoming_task, return_exceptions=True)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))

    if isinstance(courses, Exception):
        courses = []
    if isinstance(upcoming, Exception):
        upcoming = {"events": []}

    # Grade snapshot (parallel fetch, cap to first 6 courses)
    top_courses = (courses or [])[:6]
    grade_tasks = [
        mdl.get_grade_items(token, c["id"], full["moodle_userid"]) for c in top_courses
    ]
    grade_results = await asyncio.gather(*grade_tasks, return_exceptions=True)

    course_grades = []
    for c, g in zip(top_courses, grade_results):
        overall = None
        items: List[Dict[str, Any]] = []
        if not isinstance(g, Exception):
            items = mdl.summarize_grade_items(g)
            # find course total
            for it in items:
                if it.get("itemtype") == "course":
                    overall = it.get("percentage") or it.get("grade")
                    break
        course_grades.append({
            "course_id": c.get("id"),
            "course_name": c.get("fullname"),
            "overall": overall,
            "items_count": len(items),
            "progress": c.get("progress"),
        })

    events = (upcoming or {}).get("events") or []
    events_slim = [
        {
            "id": e.get("id"),
            "name": e.get("name"),
            "timestart": e.get("timestart"),
            "course": (e.get("course") or {}).get("fullname"),
            "course_id": (e.get("course") or {}).get("id"),
            "modulename": e.get("modulename"),
        }
        for e in events[:10]
    ]

    return {
        "user": {"fullname": full.get("name"), "moodle_userid": full.get("moodle_userid")},
        "courses_count": len(courses or []),
        "courses": [
            {"id": c.get("id"), "fullname": c.get("fullname"), "shortname": c.get("shortname"), "progress": c.get("progress")}
            for c in (courses or [])
        ],
        "upcoming": events_slim,
        "course_grades": course_grades,
    }


async def _collect_student_performance(token: str, user_id: int, courses: List[Dict]) -> List[Dict]:
    """Pull grade items for each course and return a flattened performance list."""
    tasks = [mdl.get_grade_items(token, c["id"], user_id) for c in courses]
    results = await asyncio.gather(*tasks, return_exceptions=True)
    out = []
    for c, res in zip(courses, results):
        if isinstance(res, Exception):
            continue
        items = mdl.summarize_grade_items(res)
        out.append({
            "course_id": c.get("id"),
            "course_name": c.get("fullname"),
            "items": items,
        })
    return out


@api_router.get("/moodle/insights")
async def moodle_insights(user=Depends(get_current_user)):
    """LLM analyzes grades and returns strengths/weaknesses + recommendations."""
    full = await _full_user(user["id"])
    token = _require_moodle(full)
    try:
        courses = await mdl.get_user_courses(token, full["moodle_userid"])
    except mdl.MoodleError as e:
        raise HTTPException(status_code=502, detail=str(e))
    if not courses:
        return {"strengths": [], "weaknesses": [], "recommendations": [], "summary": "No enrolled courses found."}

    performance = await _collect_student_performance(token, full["moodle_userid"], courses[:8])

    # Compact summary for LLM
    perf_text = []
    for p in performance:
        line = f"- Course: {p['course_name']}"
        for it in p["items"][:15]:
            line += f"\n    · {it['name']}: {it.get('percentage') or it.get('grade')} (max {it.get('max')})"
        perf_text.append(line)
    prompt_body = "\n".join(perf_text) or "No grade data yet."

    system_msg = (
        "You are an expert academic advisor. Analyze the student's grades and produce "
        "a JSON report identifying strengths, weaknesses, and actionable recommendations. "
        'Respond with ONLY valid JSON (no markdown fences) shaped like: '
        '{"summary":"...","strengths":[{"area":"...","evidence":"..."}],'
        '"weaknesses":[{"area":"...","evidence":"...","priority":"high|medium|low"}],'
        '"recommendations":[{"action":"...","why":"..."}]}'
    )
    user_prompt = (
        f"Student: {full.get('name')}\n"
        f"Grade data from Moodle across {len(performance)} courses:\n{prompt_body}\n\n"
        "Produce the JSON insights now."
    )

    session_id = f"insights-{full['id']}-{uuid.uuid4()}"
    try:
        raw = await call_claude(session_id, system_msg, user_prompt)
    except Exception:
        try:
            raw = await call_gpt(session_id, system_msg, user_prompt)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"AI service error: {str(e)}")

    text = raw.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()
    if "{" in text and "}" in text:
        text = text[text.find("{"): text.rfind("}") + 1]
    try:
        data = json.loads(text)
    except Exception:
        data = {"summary": raw[:500], "strengths": [], "weaknesses": [], "recommendations": []}
    data["performance_snapshot"] = [
        {"course": p["course_name"], "items": len(p["items"])} for p in performance
    ]
    return data


@api_router.get("/moodle/study-plan")
async def moodle_study_plan(user=Depends(get_current_user)):
    """LLM generates a study plan based on upcoming Moodle events and current courses."""
    full = await _full_user(user["id"])
    token = _require_moodle(full)
    try:
        courses_task = mdl.get_user_courses(token, full["moodle_userid"])
        upcoming_task = mdl.get_upcoming_events(token)
        courses, upcoming = await asyncio.gather(courses_task, upcoming_task, return_exceptions=True)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))
    if isinstance(courses, Exception):
        courses = []
    if isinstance(upcoming, Exception):
        upcoming = {"events": []}

    events = (upcoming or {}).get("events") or []
    lines = []
    for e in events[:20]:
        ts = e.get("timestart")
        when = datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%d %H:%M UTC") if ts else "unknown"
        lines.append(f"- {e.get('name')} ({e.get('modulename') or 'event'}) in course '{(e.get('course') or {}).get('fullname')}' due {when}")
    events_text = "\n".join(lines) or "No upcoming events."
    courses_text = "\n".join(f"- {c.get('fullname')}" for c in (courses or [])[:15]) or "No courses."

    system_msg = (
        "You are an expert study coach. Build a day-by-day study plan for the next 7 days, "
        "prioritizing the nearest deadlines and distributing effort across courses. "
        'Respond with ONLY valid JSON (no markdown fences): '
        '{"plan":[{"day":"Day 1 - Mon","focus":"...","tasks":["...","..."],"estimated_minutes":60}],'
        '"tips":["...","..."]}'
    )
    user_prompt = f"Student courses:\n{courses_text}\n\nUpcoming deadlines:\n{events_text}"

    session_id = f"plan-{full['id']}-{uuid.uuid4()}"
    try:
        raw = await call_gpt(session_id, system_msg, user_prompt)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"AI service error: {str(e)}")

    text = raw.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()
    if "{" in text and "}" in text:
        text = text[text.find("{"): text.rfind("}") + 1]
    try:
        data = json.loads(text)
    except Exception:
        data = {"plan": [], "tips": [], "raw": raw[:1000]}
    return data


# ========================= CONVERSATIONS =========================
@api_router.get("/conversations")
async def list_conversations(user=Depends(get_current_user)):
    conversations = await db.conversations.find(
        {"user_id": user["id"]}, {"_id": 0}
    ).sort("updated_at", -1).to_list(200)
    return conversations


@api_router.post("/conversations")
async def create_conversation(payload: ConversationCreate, user=Depends(get_current_user)):
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "title": payload.title or "New Conversation",
        "level": payload.level,
        "subject": payload.subject,
        "moodle_course_id": payload.moodle_course_id,
        "created_at": now,
        "updated_at": now,
    }
    await db.conversations.insert_one(doc)
    doc.pop("_id", None)
    return doc


@api_router.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: str, user=Depends(get_current_user)):
    conv = await db.conversations.find_one(
        {"id": conversation_id, "user_id": user["id"]}, {"_id": 0}
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    messages = await db.messages.find(
        {"conversation_id": conversation_id}, {"_id": 0}
    ).sort("created_at", 1).to_list(1000)
    return {"conversation": conv, "messages": messages}


@api_router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str, user=Depends(get_current_user)):
    res = await db.conversations.delete_one({"id": conversation_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    await db.messages.delete_many({"conversation_id": conversation_id})
    return {"ok": True}


# ========================= CHAT =========================
async def _save_message(conversation_id: str, role: str, content: str, model: Optional[str] = None):
    doc = {
        "id": str(uuid.uuid4()),
        "conversation_id": conversation_id,
        "role": role,
        "content": content,
        "model": model,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.messages.insert_one(doc)
    doc.pop("_id", None)
    return doc


async def _build_moodle_context(user_doc: dict, course_id: Optional[int]) -> str:
    """Fetch a compact string of Moodle context for the prompt."""
    token = user_doc.get("moodle_token")
    if not token:
        return ""
    user_id = user_doc.get("moodle_userid")
    parts: List[str] = [f"Student: {user_doc.get('name')} (Moodle user #{user_id})."]
    try:
        courses = await mdl.get_user_courses(token, user_id)
    except mdl.MoodleError:
        courses = []
    if courses:
        parts.append("Enrolled courses: " + ", ".join(c.get("fullname", "?") for c in courses[:10]))
    if course_id:
        target = next((c for c in courses if c.get("id") == course_id), None)
        if target:
            parts.append(f"Currently studying: {target.get('fullname')}.")
            # Fetch grades + contents in parallel
            try:
                grades_task = mdl.get_grade_items(token, course_id, user_id)
                contents_task = mdl.get_course_contents(token, course_id)
                grades_raw, contents = await asyncio.gather(grades_task, contents_task, return_exceptions=True)
            except Exception:
                grades_raw, contents = None, None
            if not isinstance(grades_raw, Exception) and grades_raw:
                items = mdl.summarize_grade_items(grades_raw)
                top = [f"{it['name']}: {it.get('percentage') or it.get('grade')}" for it in items[:8]]
                if top:
                    parts.append("Grades in this course: " + "; ".join(top))
            if not isinstance(contents, Exception) and contents:
                topics = [s.get("name") for s in contents if s.get("name")][:8]
                if topics:
                    parts.append("Course topics: " + ", ".join(topics))
    return "\n".join(parts)


async def _augmented_system(base_system: str, user_doc: dict, course_id: Optional[int], use_context: bool) -> str:
    if not use_context and not course_id:
        return base_system
    ctx = await _build_moodle_context(user_doc, course_id)
    if not ctx:
        return base_system
    return (
        base_system
        + "\n\nMOODLE CONTEXT (use this to ground your responses; reference specific courses/grades when relevant):\n"
        + ctx
    )


@api_router.post("/chat/send")
async def send_message(payload: SendMessageInput, user=Depends(get_current_user)):
    full_user = await _full_user(user["id"])
    conv = await db.conversations.find_one(
        {"id": payload.conversation_id, "user_id": user["id"]}, {"_id": 0}
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    user_msg = await _save_message(payload.conversation_id, "user", payload.content)

    base_system = build_tutor_system_message(payload.level, payload.subject)
    course_id = payload.moodle_course_id or conv.get("moodle_course_id")
    system_msg = await _augmented_system(base_system, full_user, course_id, payload.use_moodle_context)
    session_id = f"conv-{payload.conversation_id}-{payload.model}"

    try:
        if payload.model == "claude":
            ai_text = await call_claude(session_id, system_msg, payload.content)
        else:
            ai_text = await call_gpt(session_id, system_msg, payload.content)
    except Exception as e:
        logger.exception("LLM call failed")
        raise HTTPException(status_code=500, detail=f"AI service error: {str(e)}")

    ai_msg = await _save_message(payload.conversation_id, "assistant", ai_text, model=payload.model)

    now = datetime.now(timezone.utc).isoformat()
    update: Dict[str, Any] = {"updated_at": now}
    if conv.get("title") in (None, "", "New Conversation"):
        update["title"] = payload.content[:60]
    if payload.moodle_course_id and conv.get("moodle_course_id") != payload.moodle_course_id:
        update["moodle_course_id"] = payload.moodle_course_id
    await db.conversations.update_one({"id": payload.conversation_id}, {"$set": update})

    return {"user_message": user_msg, "ai_message": ai_msg}


@api_router.post("/chat/compare")
async def chat_compare(payload: CompareInput, user=Depends(get_current_user)):
    full_user = await _full_user(user["id"])
    base_system = build_tutor_system_message(payload.level, payload.subject)
    system_msg = await _augmented_system(
        base_system, full_user, payload.moodle_course_id, payload.use_moodle_context
    )
    session_id_c = f"compare-claude-{user['id']}-{uuid.uuid4()}"
    session_id_g = f"compare-gpt-{user['id']}-{uuid.uuid4()}"

    claude_res, gpt_res = await asyncio.gather(
        call_claude(session_id_c, system_msg, payload.content),
        call_gpt(session_id_g, system_msg, payload.content),
        return_exceptions=True,
    )

    def _to_str(x):
        if isinstance(x, Exception):
            return f"Error: {str(x)}"
        return x

    return {"claude": _to_str(claude_res), "gpt": _to_str(gpt_res)}


# ========================= QUIZ =========================
@api_router.post("/quiz/generate")
async def generate_quiz(payload: QuizGenerateInput, user=Depends(get_current_user)):
    full_user = await _full_user(user["id"])
    system_msg = (
        "You are an expert quiz author. Generate clear, accurate multiple-choice quiz questions. "
        "ALWAYS respond with ONLY valid JSON (no markdown code fences, no commentary) with this exact shape: "
        '{"questions":[{"question":"...","options":["A","B","C","D"],"correct_index":0,"explanation":"..."}]}'
    )
    if payload.moodle_course_id:
        ctx = await _build_moodle_context(full_user, payload.moodle_course_id)
        if ctx:
            system_msg += "\n\nAnchor the quiz in this Moodle context:\n" + ctx

    prompt = (
        f"Create {payload.num_questions} {payload.difficulty}-difficulty multiple-choice questions for "
        f"a {payload.level} student on the subject '{payload.subject}' about topic: '{payload.topic}'. "
        "Each question must have exactly 4 options. Provide a short explanation of the correct answer. "
        "Respond with JSON only."
    )
    session_id = f"quiz-{user['id']}-{uuid.uuid4()}"
    try:
        if payload.model == "claude":
            raw = await call_claude(session_id, system_msg, prompt)
        else:
            raw = await call_gpt(session_id, system_msg, prompt)
    except Exception as e:
        logger.exception("Quiz LLM call failed")
        raise HTTPException(status_code=500, detail=f"AI service error: {str(e)}")

    text = raw.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.lower().startswith("json"):
            text = text[4:]
        text = text.strip()
    if "{" in text and "}" in text:
        text = text[text.find("{"): text.rfind("}") + 1]
    try:
        data = json.loads(text)
        questions = data.get("questions", [])
    except Exception as e:
        logger.warning(f"Quiz parse failed: {e}")
        raise HTTPException(status_code=500, detail="Failed to parse quiz from AI response")

    return {
        "topic": payload.topic,
        "level": payload.level,
        "subject": payload.subject,
        "difficulty": payload.difficulty,
        "model": payload.model,
        "questions": questions,
    }


@api_router.get("/")
async def root():
    return {"message": "StuMan API", "status": "ok"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
