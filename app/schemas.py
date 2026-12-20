from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


CorrectionType = Literal["grammar", "vocabulary", "naturalness", "completeness"]
ChatRole = Literal["coach", "user"]
RunMode = Literal["demo", "live"]


class Correction(BaseModel):
    model_config = ConfigDict(extra="ignore")

    type: CorrectionType = "grammar"
    original: str = Field(min_length=1, max_length=500)
    better: str = Field(min_length=1, max_length=600)
    reason: str = Field(min_length=1, max_length=400)


class CoachReply(BaseModel):
    """The structured response the LLM must produce for each learner turn."""

    model_config = ConfigDict(extra="ignore")

    reply_en: str = Field(min_length=1, max_length=800)
    reply_zh: str = Field(min_length=1, max_length=800)
    correction: Correction | None = None
    praise: str = Field(default="", max_length=240)
    next_goal: str = Field(default="", max_length=240)
    closing: bool = False

    @field_validator("praise", "next_goal", mode="before")
    @classmethod
    def _none_to_empty(cls, value: object) -> object:
        return "" if value is None else value


class AudioPayload(BaseModel):
    src: str
    mime: str
    source: Literal["mock", "provider"]


class ReplyResponse(CoachReply):
    audio: AudioPayload | None = None
    provider: str
    mode: RunMode
    notice: str | None = None


class ChatHistoryItem(BaseModel):
    role: ChatRole
    content: str = Field(min_length=1, max_length=1600)


class ReplyRequest(BaseModel):
    scenario_id: str = Field(min_length=1, max_length=40)
    message: str = Field(min_length=1, max_length=1200)
    history: list[ChatHistoryItem] = Field(default_factory=list, max_length=20)

    @field_validator("message")
    @classmethod
    def _clean_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("回答不能为空")
        return cleaned


class SummaryRequest(BaseModel):
    scenario_id: str = Field(min_length=1, max_length=40)
    history: list[ChatHistoryItem] = Field(min_length=2, max_length=24)


class ScoreItem(BaseModel):
    key: Literal["completeness", "accuracy", "range"]
    label: str = Field(min_length=1, max_length=16)
    score: int = Field(ge=1, le=100)
    note: str = Field(min_length=1, max_length=200)


class Improvement(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    original: str = Field(min_length=1, max_length=500)
    better: str = Field(min_length=1, max_length=600)
    reason: str = Field(min_length=1, max_length=360)


class Summary(BaseModel):
    model_config = ConfigDict(extra="ignore")

    headline: str = Field(min_length=1, max_length=80)
    overview: str = Field(min_length=1, max_length=500)
    scores: list[ScoreItem] = Field(min_length=3, max_length=3)
    strengths: list[str] = Field(min_length=2, max_length=3)
    improvements: list[Improvement] = Field(min_length=1, max_length=3)
    next_steps: list[str] = Field(min_length=1, max_length=3)


class SummaryResponse(BaseModel):
    scenario_id: str
    headline: str
    overview: str
    overall: int
    scores: list[ScoreItem]
    strengths: list[str]
    improvements: list[Improvement]
    next_steps: list[str]
    provider: str
    mode: RunMode


class TranscriptResponse(BaseModel):
    text: str
    provider: str
    mode: RunMode


class SpeakRequest(BaseModel):
    text: str = Field(min_length=1, max_length=700)


class SpeakResponse(BaseModel):
    audio: AudioPayload


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    app: str
    version: str
    mode: RunMode
    provider: str
    model: str
    voice: str
    features: dict[str, str]
    notice: str


# --------------------------- learning plan (v0.2) -------------------------- #

GoalKey = Literal["interview", "workplace", "daily"]
ConfidenceKey = Literal["starter", "steady", "expressive"]
FocusKey = Literal["confidence", "accuracy", "naturalness", "vocabulary"]
PlanMinutes = Literal[5, 10, 15]


class PlanRequest(BaseModel):
    goal: GoalKey
    confidence: ConfidenceKey
    focus: FocusKey
    minutes: PlanMinutes


class PlanTask(BaseModel):
    id: str
    day: int = Field(ge=1, le=7)
    type: Literal["scenario", "review"]
    title: str = Field(min_length=1, max_length=80)
    description: str = Field(min_length=1, max_length=200)
    scenario_id: str | None = None
    scenario_title: str | None = None
    estimated_minutes: int = Field(ge=1, le=30)


class LearningPlan(BaseModel):
    goal: GoalKey
    goal_label: str
    confidence: ConfidenceKey
    level: str
    level_label: str
    focus: FocusKey
    focus_label: str
    daily_minutes: PlanMinutes
    profile_title: str
    profile_summary: str
    recommended_scenario_id: str
    tasks: list[PlanTask] = Field(min_length=7, max_length=7)
