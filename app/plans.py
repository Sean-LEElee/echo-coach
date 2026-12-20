"""Deterministic learning-profile engine for the v0.2 onboarding flow.

No LLM and no medical/psychometric claims: the answers are a short self-report
and the plan is a transparent rule-based recommendation. That makes the
onboarding work identically in demo and live modes and is easy to test.
"""

from __future__ import annotations

from app.schemas import LearningPlan, PlanRequest, PlanTask
from app.scenarios import get_scenario


GOAL_LABELS = {
    "interview": "面试求职",
    "workplace": "职场沟通",
    "daily": "旅行与日常",
}

LEVELS = {
    "starter": ("A2", "基础起步"),
    "steady": ("B1", "表达进阶"),
    "expressive": ("B2", "自然表达"),
}

FOCUS_LABELS = {
    "confidence": "开口习惯",
    "accuracy": "语法准确",
    "naturalness": "表达自然",
    "vocabulary": "词汇丰富",
}

FOCUS_TIPS = {
    "confidence": "先把一句话完整说出口，再追求完美。",
    "accuracy": "每轮盯住一个最值得改的语法点，当轮就用对一次。",
    "naturalness": "把纠错卡里的“更好表达”读两遍，下一次换进对话里。",
    "vocabulary": "每轮挑一个新表达，结束前用它再造一句自己的话。",
}

PROFILE_TITLES = {
    "interview": {
        "starter": "先把面试常见问题说到不卡壳",
        "steady": "有基础，现在缺一次真实面试演练",
        "expressive": "已经能说，下一步是让回答更有说服力",
    },
    "workplace": {
        "starter": "先敢在会上开口，把进展说清楚",
        "steady": "能汇报工作，下一步把风险和方案讲明白",
        "expressive": "表达已有条理，接下来练临场追问和谈判感",
    },
    "daily": {
        "starter": "先把旅行中最常用的几句话练顺",
        "steady": "日常交流没问题，下一步练得更自然",
        "expressive": "已经能应对日常，试着把表达说得更像本地人",
    },
}

# Each path is 4 hands-on scenario days + 3 review days. Titles are concrete
# actions so the learner always knows what "today's task" means.
SCENARIO_DAY_TITLES = {
    "interview": [
        ("破冰：完成第一次面试模拟", "先用示例回答或自己的话走完 4 轮，拿到第一份复盘。"),
        ("进阶：换一个项目例子再练", "这次不要看提示，刻意用观点 + 例子 + 结果来回答。"),
        ("挑战：不看提示完成 4 轮", "把项目、优势、求职动机串成一条清楚的故事线。"),
        ("结业演练：像真正面试一样完成", "对比第一次复盘，看看这次时态和表达有没有更稳。"),
    ],
    "workplace": [
        ("破冰：用英文做一次周会汇报", "用 4 轮对话练进展、风险、需要的支持和下一步。"),
        ("进阶：把风险和备选方案说清楚", "这次刻意用 I've been working on / The main blocker is 来组织表达。"),
        ("挑战：不看提示回应追问", "遇到追问先给结论，再补一句原因或计划。"),
        ("结业演练：完成一次完整项目同步", "像真正周会一样完成 4 轮，并对比上一次复盘。"),
    ],
    "daily": [
        ("破冰：完成一次咖啡店点单", "从杯型、奶类到口味要求，用完整句子说完 4 轮。"),
        ("换场景：顺利办理酒店入住", "练姓名、房型、早餐和交通这些入住必备信息。"),
        ("挑战：不看提示点一杯定制咖啡", "这次试着自己组织回答，把纠错卡里的更好表达用上。"),
        ("结业演练：完成一次完整酒店入住", "确认延迟退房和付款方式，给自己一份完整复盘。"),
    ],
}

DAILY_SCENARIOS = ["cafe", "hotel"]
REVIEW_TITLES = [
    ("错题回炉：把刚卡住的表达练会", "打开错题本，先复习上一次练习产生的纠错。"),
    ("错题回炉：再抓一轮反复错的地方", "优先复习还不熟的表达；已经掌握的直接跳过。"),
    ("错题回炉：把最常用的两句练到顺口", "完整复习剩下的错题，结业前把弱项清一轮。"),
]


def _scenario_tasks(goal: str, request: PlanRequest) -> list[dict]:
    if goal == "workplace":
        scenario_ids = ["standup"] * 4
    elif goal == "daily":
        scenario_ids = ["cafe", "hotel", "cafe", "hotel"]
    else:
        scenario_ids = ["interview"] * 4
    titles = SCENARIO_DAY_TITLES[goal]
    scenario_minutes = {5: 5, 10: 8, 15: 10}[request.minutes]
    tasks: list[dict] = []
    for index, (scenario_id, (title, description)) in enumerate(
        zip(scenario_ids, titles, strict=True)
    ):
        scenario = get_scenario(scenario_id)
        assert scenario is not None
        tasks.append(
            {
                "day": index * 2 + 1,
                "type": "scenario",
                "title": title,
                "description": description,
                "scenario_id": scenario_id,
                "scenario_title": scenario["title"],
                "estimated_minutes": scenario_minutes,
            }
        )
    return tasks


def build_learning_plan(request: PlanRequest) -> LearningPlan:
    goal_label = GOAL_LABELS[request.goal]
    level, level_label = LEVELS[request.confidence]
    scenario_tasks = _scenario_tasks(request.goal, request)
    review_minutes = {5: 2, 10: 3, 15: 5}[request.minutes]
    review_tasks = [
        {
            "day": index * 2 + 2,
            "type": "review",
            "title": title,
            "description": description,
            "estimated_minutes": review_minutes,
        }
        for index, (title, description) in enumerate(REVIEW_TITLES)
    ]
    mixed = {task["day"]: task for task in scenario_tasks + review_tasks}
    tasks: list[PlanTask] = []
    for day in range(1, 8):
        task = mixed[day]
        tasks.append(PlanTask(id=f"v1-d{day}-{task['type']}-{task.get('scenario_id') or 'review'}", **task))

    profile_summary = (
        f"你为「{goal_label}」而来，目前自评「{level_label}」。"
        f"Mia 会把「{FOCUS_LABELS[request.focus]}」放在前三天，"
        f"用 4 次真实场景 + 3 次错题复习交替推进。"
        f"每天留出 {request.minutes} 分钟，完成主线后再回看今天做得最好的一句。"
        f"{FOCUS_TIPS[request.focus]}"
    )
    return LearningPlan(
        goal=request.goal,
        goal_label=goal_label,
        confidence=request.confidence,
        level=level,
        level_label=level_label,
        focus=request.focus,
        focus_label=FOCUS_LABELS[request.focus],
        daily_minutes=request.minutes,
        profile_title=PROFILE_TITLES[request.goal][request.confidence],
        profile_summary=profile_summary,
        recommended_scenario_id=scenario_tasks[0]["scenario_id"],
        tasks=tasks,
    )
