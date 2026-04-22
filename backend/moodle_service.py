"""Moodle Web Services client.

Uses the Moodle Web Services REST endpoint with `moodle_mobile_app` service.
Auth: personal token obtained via /login/token.php using the user's Moodle
username/password.
"""
import os
import httpx
from typing import Any, Dict, List, Optional

MOODLE_URL = os.environ.get("MOODLE_URL", "").rstrip("/")
MOODLE_SERVICE = os.environ.get("MOODLE_SERVICE", "moodle_mobile_app")
REST_PATH = "/webservice/rest/server.php"
TOKEN_PATH = "/login/token.php"
DEFAULT_TIMEOUT = 25.0


class MoodleError(Exception):
    pass


async def get_token(username: str, password: str) -> Dict[str, Any]:
    """Exchange Moodle credentials for a Web Services token."""
    if not MOODLE_URL:
        raise MoodleError("MOODLE_URL is not configured")
    params = {"username": username, "password": password, "service": MOODLE_SERVICE}
    async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT) as c:
        r = await c.get(f"{MOODLE_URL}{TOKEN_PATH}", params=params)
    try:
        data = r.json()
    except Exception:
        raise MoodleError(f"Invalid response from Moodle: {r.text[:200]}")
    if "token" not in data:
        err = data.get("error") or data.get("errorcode") or "Unknown error"
        raise MoodleError(str(err))
    return data  # {token, privatetoken}


async def ws_call(
    token: str, wsfunction: str, params: Optional[Dict[str, Any]] = None
) -> Any:
    """Call a Moodle Web Services function and return parsed JSON.

    Moodle encodes arrays as key[idx]=value. For list params we flatten that way.
    """
    if not MOODLE_URL:
        raise MoodleError("MOODLE_URL is not configured")
    data: Dict[str, Any] = {
        "wstoken": token,
        "wsfunction": wsfunction,
        "moodlewsrestformat": "json",
    }
    for k, v in (params or {}).items():
        if isinstance(v, list):
            for i, item in enumerate(v):
                if isinstance(item, dict):
                    for ik, iv in item.items():
                        data[f"{k}[{i}][{ik}]"] = iv
                else:
                    data[f"{k}[{i}]"] = item
        elif isinstance(v, dict):
            for ik, iv in v.items():
                data[f"{k}[{ik}]"] = iv
        elif v is not None:
            data[k] = v

    async with httpx.AsyncClient(timeout=DEFAULT_TIMEOUT) as c:
        r = await c.post(f"{MOODLE_URL}{REST_PATH}", data=data)
    try:
        parsed = r.json()
    except Exception:
        raise MoodleError(f"Moodle returned non-JSON: {r.text[:200]}")
    if isinstance(parsed, dict) and parsed.get("exception"):
        raise MoodleError(parsed.get("message") or parsed.get("errorcode") or "Moodle error")
    return parsed


# --- High-level helpers ---

async def get_site_info(token: str) -> Dict[str, Any]:
    return await ws_call(token, "core_webservice_get_site_info")


async def get_user_courses(token: str, user_id: int) -> List[Dict[str, Any]]:
    res = await ws_call(token, "core_enrol_get_users_courses", {"userid": user_id})
    return res if isinstance(res, list) else []


async def get_course_contents(token: str, course_id: int) -> List[Dict[str, Any]]:
    res = await ws_call(token, "core_course_get_contents", {"courseid": course_id})
    return res if isinstance(res, list) else []


async def get_grades_table(token: str, course_id: int, user_id: int) -> Dict[str, Any]:
    return await ws_call(
        token,
        "gradereport_user_get_grades_table",
        {"courseid": course_id, "userid": user_id},
    )


async def get_grade_items(token: str, course_id: int, user_id: int) -> Dict[str, Any]:
    return await ws_call(
        token,
        "gradereport_user_get_grade_items",
        {"courseid": course_id, "userid": user_id},
    )


async def get_upcoming_events(token: str) -> Dict[str, Any]:
    return await ws_call(token, "core_calendar_get_calendar_upcoming_view")


async def get_assignments(token: str, course_ids: List[int]) -> Dict[str, Any]:
    return await ws_call(
        token, "mod_assign_get_assignments", {"courseids": course_ids}
    )


async def get_quiz_attempts(token: str, quiz_id: int, user_id: int) -> Dict[str, Any]:
    return await ws_call(
        token,
        "mod_quiz_get_user_attempts",
        {"quizid": quiz_id, "userid": user_id, "status": "finished"},
    )


async def get_course_quizzes(token: str, course_ids: List[int]) -> Dict[str, Any]:
    return await ws_call(token, "mod_quiz_get_quizzes_by_courses", {"courseids": course_ids})


def summarize_grade_items(grade_items: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Flatten grade items response into a compact list of (name, grade, percent, max)."""
    out: List[Dict[str, Any]] = []
    users = (grade_items or {}).get("usergrades") or []
    for u in users:
        for item in (u.get("gradeitems") or []):
            out.append({
                "name": item.get("itemname") or item.get("itemtype") or "Item",
                "grade": item.get("graderaw") if item.get("graderaw") is not None else item.get("gradeformatted"),
                "percentage": item.get("percentageformatted"),
                "max": item.get("grademax"),
                "feedback": (item.get("feedback") or "")[:500],
                "itemtype": item.get("itemtype"),
                "category": item.get("categoryid"),
            })
    return out
