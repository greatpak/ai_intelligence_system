"""StuMan backend API tests."""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://edu-genius-ai-3.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@example.com"
ADMIN_PASSWORD = "admin123"


# ---------- Fixtures ----------
@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=30)
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    return r.json()["token"]


@pytest.fixture(scope="session")
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


# ---------- Health ----------
class TestHealth:
    def test_root(self):
        r = requests.get(f"{API}/", timeout=15)
        assert r.status_code == 200
        data = r.json()
        assert data.get("status") == "ok"


# ---------- Auth ----------
class TestAuth:
    def test_admin_login_returns_token_and_user(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=15)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "token" in d and isinstance(d["token"], str) and len(d["token"]) > 20
        assert "user" in d
        assert d["user"]["email"] == ADMIN_EMAIL
        assert d["user"]["role"] == "admin"
        # ensure no sensitive fields leak
        assert "password_hash" not in d["user"]
        assert "_id" not in d["user"]

    def test_admin_login_bad_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=15)
        assert r.status_code == 401

    def test_me_with_token(self, admin_headers):
        r = requests.get(f"{API}/auth/me", headers=admin_headers, timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["email"] == ADMIN_EMAIL

    def test_me_without_token(self):
        r = requests.get(f"{API}/auth/me", timeout=15)
        assert r.status_code == 401

    def test_moodle_login_bad_creds(self):
        r = requests.post(
            f"{API}/auth/moodle-login",
            json={"username": "definitely-not-a-real-user", "password": "wrong-pw"},
            timeout=40,
        )
        assert r.status_code == 401, f"Expected 401, got {r.status_code}: {r.text}"
        d = r.json()
        assert "detail" in d
        assert "Moodle login failed" in d["detail"]


# ---------- Moodle endpoints (admin/local user has no moodle_token) ----------
class TestMoodleEndpoints:
    MOODLE_GETS = [
        "/moodle/dashboard",
        "/moodle/courses",
        "/moodle/upcoming",
        "/moodle/insights",
        "/moodle/study-plan",
    ]

    @pytest.mark.parametrize("path", MOODLE_GETS)
    def test_requires_auth(self, path):
        r = requests.get(f"{API}{path}", timeout=15)
        assert r.status_code == 401, f"{path} should require auth, got {r.status_code}"

    @pytest.mark.parametrize("path", MOODLE_GETS)
    def test_admin_has_no_moodle_returns_400(self, path, admin_headers):
        r = requests.get(f"{API}{path}", headers=admin_headers, timeout=20)
        assert r.status_code == 400, f"{path} should return 400 for non-moodle user, got {r.status_code}: {r.text}"
        d = r.json()
        assert "Not connected to Moodle" in d.get("detail", "")


# ---------- Conversations CRUD ----------
class TestConversations:
    def test_unauth_list(self):
        r = requests.get(f"{API}/conversations", timeout=15)
        assert r.status_code == 401

    def test_create_list_get_delete(self, admin_headers):
        # Create
        r = requests.post(
            f"{API}/conversations",
            headers=admin_headers,
            json={"title": "TEST_Conversation", "level": "all", "subject": "General"},
            timeout=15,
        )
        assert r.status_code == 200, r.text
        conv = r.json()
        assert "id" in conv
        assert conv["title"] == "TEST_Conversation"
        assert conv["user_id"]
        cid = conv["id"]

        # List - should include
        r = requests.get(f"{API}/conversations", headers=admin_headers, timeout=15)
        assert r.status_code == 200
        ids = [c["id"] for c in r.json()]
        assert cid in ids

        # Get details
        r = requests.get(f"{API}/conversations/{cid}", headers=admin_headers, timeout=15)
        assert r.status_code == 200
        d = r.json()
        assert d["conversation"]["id"] == cid
        assert isinstance(d["messages"], list)

        # Delete
        r = requests.delete(f"{API}/conversations/{cid}", headers=admin_headers, timeout=15)
        assert r.status_code == 200

        # Verify gone
        r = requests.get(f"{API}/conversations/{cid}", headers=admin_headers, timeout=15)
        assert r.status_code == 404

    def test_get_nonexistent(self, admin_headers):
        r = requests.get(f"{API}/conversations/does-not-exist-uuid", headers=admin_headers, timeout=15)
        assert r.status_code == 404


# ---------- Chat ----------
class TestChat:
    @pytest.fixture(scope="class")
    def conversation_id(self, admin_headers):
        r = requests.post(
            f"{API}/conversations",
            headers=admin_headers,
            json={"title": "TEST_ChatConv", "level": "all", "subject": "Science"},
            timeout=15,
        )
        assert r.status_code == 200
        cid = r.json()["id"]
        yield cid
        # cleanup
        requests.delete(f"{API}/conversations/{cid}", headers=admin_headers, timeout=15)

    def test_send_gpt(self, admin_headers, conversation_id):
        payload = {
            "conversation_id": conversation_id,
            "content": "Say hello in 5 words.",
            "model": "gpt",
            "use_moodle_context": False,
        }
        r = requests.post(f"{API}/chat/send", headers=admin_headers, json=payload, timeout=120)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "user_message" in d and "ai_message" in d
        assert d["user_message"]["role"] == "user"
        assert d["ai_message"]["role"] == "assistant"
        assert isinstance(d["ai_message"]["content"], str) and len(d["ai_message"]["content"]) > 0
        assert d["ai_message"]["model"] == "gpt"

    def test_send_claude(self, admin_headers, conversation_id):
        payload = {
            "conversation_id": conversation_id,
            "content": "What is 2+2? Answer briefly.",
            "model": "claude",
            "use_moodle_context": False,
        }
        r = requests.post(f"{API}/chat/send", headers=admin_headers, json=payload, timeout=120)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["ai_message"]["model"] == "claude"
        assert len(d["ai_message"]["content"]) > 0

    def test_compare(self, admin_headers):
        payload = {"content": "Define photosynthesis in 2 sentences.", "use_moodle_context": False}
        r = requests.post(f"{API}/chat/compare", headers=admin_headers, json=payload, timeout=180)
        assert r.status_code == 200, r.text
        d = r.json()
        assert "claude" in d and "gpt" in d
        assert isinstance(d["claude"], str) and isinstance(d["gpt"], str)
        # both should have non-empty content
        assert len(d["claude"]) > 0
        assert len(d["gpt"]) > 0
        # neither should be an error
        assert not d["claude"].startswith("Error:"), f"Claude error: {d['claude'][:300]}"
        assert not d["gpt"].startswith("Error:"), f"GPT error: {d['gpt'][:300]}"


# ---------- Quiz ----------
class TestQuiz:
    def _validate_quiz(self, data, expected_model):
        assert "questions" in data
        qs = data["questions"]
        assert isinstance(qs, list) and len(qs) >= 1
        for q in qs:
            assert "question" in q and isinstance(q["question"], str)
            assert "options" in q and isinstance(q["options"], list) and len(q["options"]) == 4
            assert "correct_index" in q and isinstance(q["correct_index"], int)
            assert 0 <= q["correct_index"] < 4
        assert data.get("model") == expected_model

    def test_quiz_gpt(self, admin_headers):
        payload = {"topic": "Photosynthesis", "num_questions": 3, "model": "gpt"}
        r = requests.post(f"{API}/quiz/generate", headers=admin_headers, json=payload, timeout=180)
        assert r.status_code == 200, r.text
        self._validate_quiz(r.json(), "gpt")

    def test_quiz_claude(self, admin_headers):
        payload = {"topic": "Newton's laws of motion", "num_questions": 3, "model": "claude"}
        r = requests.post(f"{API}/quiz/generate", headers=admin_headers, json=payload, timeout=180)
        assert r.status_code == 200, r.text
        self._validate_quiz(r.json(), "claude")

    def test_quiz_unauth(self):
        r = requests.post(f"{API}/quiz/generate", json={"topic": "Math", "num_questions": 2}, timeout=15)
        assert r.status_code == 401
