import os
from emergentintegrations.llm.chat import LlmChat, UserMessage

CLAUDE_MODEL = "claude-sonnet-4-5-20250929"
GPT_MODEL = "gpt-5.2"


def build_tutor_system_message(level: str, subject: str) -> str:
    level_map = {
        "k12": "a K-12 student (elementary through high school)",
        "college": "a college/university student",
        "exam": "a student preparing for competitive exams",
        "all": "a student of any level",
    }
    level_desc = level_map.get(level, level_map["all"])
    return (
        f"You are an expert, friendly, and patient education tutor helping {level_desc}. "
        f"The subject focus is: {subject}. "
        "Break down complex concepts into simple, clear explanations. "
        "Use analogies, examples, and step-by-step reasoning. "
        "Ask clarifying questions when helpful. Encourage curiosity. "
        "Format responses with short paragraphs, bullet points, and markdown headings when appropriate. "
        "If the student asks something off-topic or inappropriate, gently redirect them back to learning."
    )


async def call_model(
    provider: str,
    model: str,
    session_id: str,
    system_message: str,
    user_text: str,
) -> str:
    api_key = os.environ["EMERGENT_LLM_KEY"]
    chat = LlmChat(
        api_key=api_key,
        session_id=session_id,
        system_message=system_message,
    ).with_model(provider, model)
    response = await chat.send_message(UserMessage(text=user_text))
    return response


async def call_claude(session_id: str, system_message: str, user_text: str) -> str:
    return await call_model("anthropic", CLAUDE_MODEL, session_id, system_message, user_text)


async def call_gpt(session_id: str, system_message: str, user_text: str) -> str:
    return await call_model("openai", GPT_MODEL, session_id, system_message, user_text)
