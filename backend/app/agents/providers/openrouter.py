from typing import Optional

from openai import OpenAI

from app.agents.base import LLMProvider
from app.config import AgentConfig


class OpenRouterProvider(LLMProvider):
    """
    OpenRouter: gateway tới nhiều model (Llama, Mistral, Gemini...)
    Docs: https://openrouter.ai/docs
    """

    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None):
        self.api_key = api_key or AgentConfig.OPENROUTER_API_KEY
        if not self.api_key:
            raise ValueError("OPENROUTER_API_KEY not found")

        self.model = model or AgentConfig.OPENROUTER_MODEL
        if not self.model or not self.model.strip():
            raise ValueError("OPENROUTER_MODEL is not set. Configure a valid OpenRouter model ID.")

        self.client = OpenAI(
            api_key=self.api_key,
            base_url=AgentConfig.OPENROUTER_BASE_URL,
        )

    def generate_sql(self, prompt: str, system_prompt: str = None) -> str:
        if not system_prompt:
            system_prompt = "Bạn là SQL expert. Chỉ trả về SQL query, không giải thích thêm."

        response = self.client.chat.completions.create(
            model=self.model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt},
            ],
            temperature=AgentConfig.TEMPERATURE,
            max_tokens=AgentConfig.MAX_TOKENS,
        )

        if not response.choices:
            raise RuntimeError("OpenRouter returned an empty choices list.")

        choice = response.choices[0]
        message = choice.message
        content = message.content

        # Some OpenRouter models can return tool calls/refusals without text content.
        # This agent expects plain SQL/intent text, so fail with a useful diagnostic
        # instead of calling .strip() on None.
        if content is None:
            refusal = getattr(message, "refusal", None)
            tool_calls = getattr(message, "tool_calls", None)
            finish_reason = getattr(choice, "finish_reason", None)
            details = []
            if refusal:
                details.append(f"refusal={refusal}")
            if tool_calls:
                details.append("tool_calls returned but this agent does not use tools")
            if finish_reason:
                details.append(f"finish_reason={finish_reason}")
            suffix = f" ({'; '.join(details)})" if details else ""
            raise RuntimeError(
                "OpenRouter returned no text content; choose a text-generation model "
                "or adjust the model's response settings" + suffix
            )

        if isinstance(content, list):
            # Normalize OpenAI-compatible structured text content.
            text_parts = [
                item.get("text", "")
                for item in content
                if isinstance(item, dict) and item.get("type") == "text"
            ]
            content = "\\n".join(part for part in text_parts if part)

        if not isinstance(content, str) or not content.strip():
            raise RuntimeError("OpenRouter returned empty or unsupported text content.")

        return content.strip()

    @property
    def provider_name(self) -> str:
        return f"openrouter/{self.model}"
