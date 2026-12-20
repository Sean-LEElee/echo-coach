from __future__ import annotations

from copy import deepcopy
from typing import Any


def _opening(en: str, zh: str, next_goal: str) -> dict[str, Any]:
    return {
        "reply_en": en,
        "reply_zh": zh,
        "correction": None,
        "praise": "",
        "next_goal": next_goal,
        "closing": False,
    }


SCENARIOS: list[dict[str, Any]] = [
    {
        "id": "interview",
        "title": "面试自我介绍",
        "english_title": "Introduce yourself",
        "kicker": "INTERVIEW",
        "accent": "lime",
        "featured": True,
        "level": "B1",
        "level_label": "进阶",
        "minutes": 5,
        "tagline": "把经历讲成一个有记忆点的故事。",
        "description": "Mia 会扮演面试官，用 4 个真实问题带你练背景介绍、项目亮点、个人优势和求职动机。",
        "goals": [
            "用 2–3 句话介绍自己的背景",
            "讲一个能证明能力的项目",
            "说清你的优势与求职动机",
        ],
        "hints": [
            "I studied ... and I have ... experience in ...",
            "One project I'm proud of is ...",
            "I'm especially good at ... because ...",
            "I'd be a great fit because ...",
        ],
        "opening": _opening(
            "Hi, I'm Mia. Thanks for coming in today. To get us started, could you tell me a little about yourself?",
            "嗨，我是 Mia，感谢你今天来参加面试。先请你简单介绍一下自己吧。",
            "用 2–3 句话介绍你的背景和求职方向",
        ),
    },
    {
        "id": "cafe",
        "title": "咖啡店点单",
        "english_title": "Order with ease",
        "kicker": "EVERYDAY",
        "accent": "peach",
        "featured": False,
        "level": "A2",
        "level_label": "入门",
        "minutes": 5,
        "tagline": "从进门到结账，点得自然又从容。",
        "description": "从点单到结账，练会一杯咖啡背后最常用的 4 组表达：杯型、口味、过敏原和付款。",
        "goals": [
            "说清杯型、奶类和冷热",
            "补充甜度等口味要求",
            "确认成分并完成付款",
        ],
        "hints": [
            "I'd like a ..., please.",
            "Could you make it ...?",
            "Does it contain ...?",
            "Can I pay by ...?",
        ],
        "opening": _opening(
            "Hi there! Welcome to Mellow Bean. What can I get for you today?",
            "你好，欢迎来到 Mellow Bean。今天想喝点什么？",
            "点一杯咖啡，说清杯型和奶的种类",
        ),
    },
    {
        "id": "hotel",
        "title": "酒店入住",
        "english_title": "Check in smoothly",
        "kicker": "TRAVEL",
        "accent": "sky",
        "featured": False,
        "level": "A2–B1",
        "level_label": "基础",
        "minutes": 5,
        "tagline": "报上预订、确认房型，练会礼貌提问。",
        "description": "从报上预订到确认早餐和退房时间，把入住流程一次说顺，也把礼貌疑问句练熟。",
        "goals": [
            "报上姓名与预订信息",
            "确认早餐、房型和付款方式",
            "询问位置、时间等实用信息",
        ],
        "hints": [
            "I have a reservation under the name ...",
            "Is breakfast included?",
            "Could you tell me where ... is?",
            "Can I have a late check-out?",
        ],
        "opening": _opening(
            "Good evening, welcome to Harbor House. Do you have a reservation with us?",
            "晚上好，欢迎入住 Harbor House。请问您有预订吗？",
            "报上姓名和预订信息",
        ),
    },
    {
        "id": "standup",
        "title": "英文会议发言",
        "english_title": "Speak up in a meeting",
        "kicker": "WORKPLACE",
        "accent": "violet",
        "featured": False,
        "level": "B1",
        "level_label": "进阶",
        "minutes": 5,
        "tagline": "用英文汇报进展、解释风险，再给出下一步方案。",
        "description": "Mia 会扮演项目经理，用 4 个真实追问带你练周会进展汇报、风险说明、需要的支持和备选方案。",
        "goals": [
            "用 2–3 句话讲清进展和当前状态",
            "说明一个风险或阻塞点及其影响",
            "回应追问并提出可执行的下一步",
        ],
        "hints": [
            "This week I've been working on ...",
            "We're on track to ...",
            "The main blocker is ...",
            "If that doesn't work, I'll ...",
        ],
        "opening": _opening(
            "Hi, thanks for joining the weekly sync. Could you give us a quick update on your part of the project?",
            "大家好，感谢参加本周同步会。能简单说说你负责部分的进展吗？",
            "用 2–3 句话汇报进展和当前状态",
        ),
    },
]

SCENARIOS_BY_ID: dict[str, dict[str, Any]] = {item["id"]: item for item in SCENARIOS}


# The demo provider uses a deterministic, hand-written script. Every sample
# answer is intentionally chosen to show one useful teaching point.
MOCK_STEPS: dict[str, list[dict[str, Any]]] = {
    "interview": [
        {
            "sample_answer": "Hi Mia, I'm Chenyu. I studied software engineering and I have one year experience in AI application development. I enjoy turning ideas into real products.",
            "correction": {
                "type": "naturalness",
                "original": "one year experience",
                "better": "one year of experience",
                "reason": "表示“一年的经验”时，更自然的说法是 one year of experience。",
            },
            "praise": "开头很自然，背景也交代得很清楚。",
            "reply_en": "Nice to meet you, Chenyu. That's a clear introduction. Now, could you tell me about a project you're especially proud of, and what your role was?",
            "reply_zh": "很高兴认识你，辰宇。你的介绍很清晰。接下来，能分享一个你特别有成就感的项目，以及你在其中负责什么吗？",
            "next_goal": "用一个具体项目说明你的能力和贡献",
            "closing": False,
        },
        {
            "sample_answer": "I build a hospital guidance assistant. My main job was to design the conversation flow and make sure the answers were safe and useful.",
            "correction": {
                "type": "grammar",
                "original": "I build a hospital guidance assistant.",
                "better": "I built a hospital guidance assistant.",
                "reason": "项目已经完成，描述过去的动作应使用一般过去时 built。",
            },
            "praise": "你用项目本身来证明能力，这比只说“我很优秀”更有说服力。",
            "reply_en": "That's a strong example. I like how you focused on your own contribution. What would you say is your biggest strength for this role?",
            "reply_zh": "这是一个很有力的例子。我很喜欢你聚焦在自己的贡献上。那么，你觉得应聘这个岗位最大的优势是什么？",
            "next_goal": "用观点 + 例子说明你的最大优势",
            "closing": False,
        },
        {
            "sample_answer": "I would say my biggest strength is problem-solving. When I face a difficult problem, I try to find the real reason first instead of guessing. I'm also good at explain technical ideas to non-technical people.",
            "correction": {
                "type": "grammar",
                "original": "I'm also good at explain technical ideas to non-technical people.",
                "better": "I'm also good at explaining technical ideas to non-technical people.",
                "reason": "be good at 后面的动词要用 -ing 形式，所以用 explaining。",
            },
            "praise": "有观点、有方法，也给出了具体场景。",
            "reply_en": "Very clear. Your example shows how you work, not just what you know. One last question: why do you think you're a good fit for this role?",
            "reply_zh": "非常清楚。你的例子展示了你如何工作，而不只是你知道什么。最后一个问题：你为什么觉得自己适合这个岗位？",
            "next_goal": "把个人经历和岗位需求连接起来",
            "closing": False,
        },
        {
            "sample_answer": "I'm interested in this role because your team use AI to solve real problems. I have experience building AI applications, and I enjoy working closely with users. I believe I can contribute quickly and keep learning.",
            "correction": {
                "type": "grammar",
                "original": "your team use AI to solve real problems",
                "better": "your team uses AI to solve real problems",
                "reason": "team 在这里是单数主语，一般现在时动词要用 uses。",
            },
            "praise": "最后一句把兴趣、经验和岗位需求串了起来，很有说服力。",
            "reply_en": "Thank you, Chenyu. That gives me a clear picture of your experience and how you think. We'll be in touch about the next steps. Keep practicing—you're doing well!",
            "reply_zh": "谢谢你，辰宇。你让我清楚地了解了你的经历和思考方式。我们会再联系你沟通后续安排。继续练习，你做得很好！",
            "next_goal": "",
            "closing": True,
        },
    ],
    "cafe": [
        {
            "sample_answer": "Hi, I'd like a medium size latte with oat milk, please.",
            "correction": {
                "type": "naturalness",
                "original": "a medium size latte",
                "better": "a medium latte",
                "reason": "medium 本身已经表示杯型，后面不用再加 size。",
            },
            "praise": "礼貌又完整，杯型和奶的种类都说清楚了。",
            "reply_en": "Got it—one medium latte with oat milk. Would you like that hot or iced?",
            "reply_zh": "好的，一杯中杯燕麦奶拿铁。要热的还是冰的？",
            "next_goal": "回答冷热，并补充一个口味要求",
            "closing": False,
        },
        {
            "sample_answer": "Iced, please. And can you make it less sweet? I don't like drinks too much sugar.",
            "correction": {
                "type": "grammar",
                "original": "I don't like drinks too much sugar.",
                "better": "I don't like drinks with too much sugar.",
                "reason": "用 with 引出饮料里的成分或特点，句子结构才完整。",
            },
            "praise": "你清楚地说出了冷热和甜度两个要求。",
            "reply_en": "Of course—I'll make it half sweet. Anything to eat with that? Our almond croissants just came out of the oven.",
            "reply_zh": "当然，我做成半糖。要配点什么吃的吗？我们的杏仁可颂刚出炉。",
            "next_goal": "加点一份小食，并确认它是否含有过敏原",
            "closing": False,
        },
        {
            "sample_answer": "That sounds good. I will take one almond croissant. It is contain nuts?",
            "correction": {
                "type": "grammar",
                "original": "It is contain nuts?",
                "better": "Does it contain nuts?",
                "reason": "询问食物是否含有某种成分，用 Does it contain ...? 更自然。",
            },
            "praise": "你主动确认了过敏原，这是很实用的一句。",
            "reply_en": "Yes, it does—it's made with almonds. Just a heads-up if you have any allergies. Anything else for you today?",
            "reply_zh": "是的，它含杏仁。如果你对坚果过敏要留意一下。今天还需要别的吗？",
            "next_goal": "结束点单，并选择一种付款方式",
            "closing": False,
        },
        {
            "sample_answer": "No, that's all. I will pay by Apple Pay. Can I get a receipt?",
            "correction": {
                "type": "naturalness",
                "original": "I will pay by Apple Pay.",
                "better": "I'll pay by Apple Pay.",
                "reason": "口语里常用 I'll 表示当下决定，听起来更自然、更轻松。",
            },
            "praise": "自然收尾，信息很完整。",
            "reply_en": "Perfect. One iced medium oat latte, half sweet, and one almond croissant. Your total is twelve dollars and fifty cents. I'll bring everything over when it's ready—enjoy!",
            "reply_zh": "好的，一杯冰中杯燕麦拿铁、半糖，加一个杏仁可颂。一共 12 美元 50 美分。准备好后我给你送过去，请慢用！",
            "next_goal": "",
            "closing": True,
        },
    ],
    "hotel": [
        {
            "sample_answer": "Yes, I have a reservation under the name Chenyu Li. I booked a double room for three nights.",
            "correction": None,
            "praise": "姓名、房型和入住晚数都交代得很清楚。",
            "reply_en": "Welcome, Mr. Li. I see your reservation for three nights. Could I see your passport, please?",
            "reply_zh": "欢迎您，李先生。我看到了您三晚的预订。可以出示一下护照吗？",
            "next_goal": "出示证件，并确认早餐是否包含",
            "closing": False,
        },
        {
            "sample_answer": "Sure, here you are. Is the breakfast include in the room?",
            "correction": {
                "type": "grammar",
                "original": "Is the breakfast include in the room?",
                "better": "Is breakfast included in the room?",
                "reason": "早餐是“被包含”的，要用过去分词 included；泛指 breakfast 时不需要 the。",
            },
            "praise": "你主动确认了早餐，这一点很实用。",
            "reply_en": "Yes, breakfast is included and it's served from seven to ten on the second floor. Would you like a room with a city view or a harbor view?",
            "reply_zh": "是的，含早餐，早上 7 点到 10 点在二楼供应。您想住城景房还是海港景房？",
            "next_goal": "选择房型，并询问一个位置问题",
            "closing": False,
        },
        {
            "sample_answer": "A harbor view, please. Could you tell me where is the nearest subway station?",
            "correction": {
                "type": "grammar",
                "original": "Could you tell me where is the nearest subway station?",
                "better": "Could you tell me where the nearest subway station is?",
                "reason": "在 Could you tell me... 后面，间接问句要用陈述语序：where + 主语 + is。",
            },
            "praise": "选了房型，也问出了一个对旅行很有用的问题。",
            "reply_en": "Good choice—the harbor view is lovely in the evening. The nearest station is about a five-minute walk. Go out of the main entrance, turn left, and you'll see it across the street. How would you like to pay for the room?",
            "reply_zh": "好眼光，海港景在傍晚特别漂亮。最近的地铁站步行大约 5 分钟：出大门左转，在马路对面就能看到。房费您想怎么支付？",
            "next_goal": "确认付款方式和退房时间",
            "closing": False,
        },
        {
            "sample_answer": "I'll pay by credit card. By the way, can I have a late check-out at one o'clock?",
            "correction": None,
            "praise": "付款方式和延迟退房都问得很礼貌。",
            "reply_en": "Certainly. We can offer a late check-out until one o'clock. Here is your key card for room 508. Enjoy your stay, Mr. Li!",
            "reply_zh": "当然可以，我们可以为您延迟到下午 1 点退房。这是 508 房的房卡。祝您入住愉快，李先生！",
            "next_goal": "",
            "closing": True,
        },
    ],
    "standup": [
        {
            "sample_answer": "Sure. This week I am working on the user testing for our new app. We finished eight interviews and we are on track to launch the beta next Friday.",
            "correction": {
                "type": "grammar",
                "original": "This week I am working on",
                "better": "This week I've been working on",
                "reason": "描述从过去持续到现在的动作，用现在完成进行时更自然。",
            },
            "praise": "进展、数据和下一步都很清楚。",
            "reply_en": "Thanks. The testing numbers sound useful. Are there any risks to the Friday beta launch?",
            "reply_zh": "谢谢。测试数据很有参考价值。周五的测试版发布有什么风险吗？",
            "next_goal": "说明一个风险或阻塞点，并解释影响",
            "closing": False,
        },
        {
            "sample_answer": "We have one blocker. The design team still working on the payment page, so we may need two more days.",
            "correction": {
                "type": "grammar",
                "original": "The design team still working on the payment page",
                "better": "The design team is still working on the payment page",
                "reason": "现在进行时要保持 be + doing 完整，主语后需要 is。",
            },
            "praise": "你提前说出风险，还给出了具体影响。",
            "reply_en": "Thanks for flagging that early. If we move the launch by two days, what do you need from the other teams?",
            "reply_zh": "谢谢你这么早提出来。如果发布推迟两天，你需要其他团队提供什么支持？",
            "next_goal": "提出你需要的支持，并说明下一步动作",
            "closing": False,
        },
        {
            "sample_answer": "We already tell the stakeholders about the delay, but they want a detailed plan by tomorrow. I need the design team to confirm a new date today.",
            "correction": {
                "type": "grammar",
                "original": "We already tell the stakeholders about the delay",
                "better": "We've already told the stakeholders about the delay",
                "reason": "已经完成的动作并对现在有影响，用现在完成时更自然。",
            },
            "praise": "你把沟通现状和需要的支持都说得很具体。",
            "reply_en": "Understood. I can help you push the design team for a date today. What will you do if they can't confirm by five o'clock?",
            "reply_zh": "明白了。我今天可以帮你催设计团队给出日期。如果他们五点前还是确认不了，你会怎么处理？",
            "next_goal": "给出一个备选方案，说明你会怎么处理",
            "closing": False,
        },
        {
            "sample_answer": "If they can't confirm by five, I will propose a phased launch. We can release the basic features first and add payment next week.",
            "correction": None,
            "praise": "备选方案具体、可执行，也考虑了用户影响。",
            "reply_en": "That sounds practical. Thanks for bringing a clear plan to the table. Let's touch base tomorrow morning and keep the team updated. Great job!",
            "reply_zh": "这个方案很务实。谢谢你带着清晰的计划来开会。我们明早再同步，并随时向团队更新进展。做得好！",
            "next_goal": "",
            "closing": True,
        },
    ],
}


MOCK_SUMMARIES: dict[str, dict[str, Any]] = {
    "interview": {
        "headline": "经历讲得具体，时态再稳一点",
        "overview": "你能围绕问题给出清晰、有细节的回答，尤其擅长用项目例子支撑观点。把过去时和固定搭配再打磨一下，整段表达会更可信、更自然。",
        "scores": [
            {
                "key": "completeness",
                "label": "内容完整",
                "score": 88,
                "note": "四个问题都有回应，信息点齐全。",
            },
            {
                "key": "accuracy",
                "label": "表达准确",
                "score": 76,
                "note": "主要失分在过去时、主谓一致和固定搭配。",
            },
            {
                "key": "range",
                "label": "句式丰富",
                "score": 82,
                "note": "能使用观点、例子和原因句，连接词还可以更丰富。",
            },
        ],
        "strengths": [
            "用专业、经验和求职方向三句话，快速建立了清晰的个人画像。",
            "讲到项目时，不只说“负责”，还说明了你具体做了什么。",
            "结尾把个人经历和岗位需求连接起来，回答有说服力。",
        ],
        "improvements": [
            {
                "title": "描述已完成项目用过去式",
                "original": "I build a hospital guidance assistant.",
                "better": "I built a hospital guidance assistant.",
                "reason": "已完成的项目用一般过去时，听的人会立刻明白这是过去的经历。",
            },
            {
                "title": "固定搭配：be good at doing",
                "original": "I'm also good at explain technical ideas...",
                "better": "I'm also good at explaining technical ideas...",
                "reason": "介词 at 后面接动名词，be good at doing sth. 是固定搭配。",
            },
            {
                "title": "一般现在时的主谓一致",
                "original": "your team use AI to solve real problems",
                "better": "your team uses AI to solve real problems",
                "reason": "team 在这里是单数主语，一般现在时动词要用 uses。",
            },
        ],
        "next_steps": [
            "保持“观点 + 例子 + 结果”的回答结构，再给项目补一个可量化的结果。",
            "复盘录音时，专门检查过去式动词，再练一次“项目介绍”。",
        ],
    },
    "cafe": {
        "headline": "点单流程很顺，细节表达再自然一点",
        "overview": "从饮品、冷热到付款，你完整地完成了点单任务。表达礼貌、目的明确，只需要留意固定搭配和疑问句结构。",
        "scores": [
            {
                "key": "completeness",
                "label": "内容完整",
                "score": 90,
                "note": "从点单到付款，四轮任务全部完成。",
            },
            {
                "key": "accuracy",
                "label": "表达准确",
                "score": 78,
                "note": "少数自然度和疑问句结构需要注意。",
            },
            {
                "key": "range",
                "label": "句式丰富",
                "score": 80,
                "note": "能表达偏好、询问成分和付款方式。",
            },
        ],
        "strengths": [
            "能一次说清杯型、奶类、冷热和甜度，信息很完整。",
            "会用 I'd like / Could I ...? 这类礼貌表达。",
            "主动询问过敏原，考虑到了真实交流里的安全细节。",
        ],
        "improvements": [
            {
                "title": "杯型的自然说法",
                "original": "a medium size latte",
                "better": "a medium latte",
                "reason": "medium 本身就表示杯型，不需要再加 size。",
            },
            {
                "title": "用 with 补充饮料的特点",
                "original": "I don't like drinks too much sugar.",
                "better": "I don't like drinks with too much sugar.",
                "reason": "用 with 引出饮料里的成分或特点，句子结构才完整。",
            },
            {
                "title": "询问成分用 Does it contain...?",
                "original": "It is contain nuts?",
                "better": "Does it contain nuts?",
                "reason": "询问食物是否含有某种成分，用 Does it contain ...? 更自然。",
            },
        ],
        "next_steps": [
            "下次试着加一个限定条件：extra hot / less ice / for here or to go。",
            "把 Does it contain ...? 和 Is ... included? 各说三遍，练到不用想。",
        ],
    },
    "hotel": {
        "headline": "入住表达很清楚，礼貌疑问句再稳一点",
        "overview": "你顺利完成了报上预订、确认早餐、选择房型和询问交通的任务。内容有条理，信息也准确，接下来重点打磨间接问句和被动语态。",
        "scores": [
            {
                "key": "completeness",
                "label": "内容完整",
                "score": 88,
                "note": "入住关键信息都覆盖到了。",
            },
            {
                "key": "accuracy",
                "label": "表达准确",
                "score": 76,
                "note": "重点是被动语态和间接问句的语序。",
            },
            {
                "key": "range",
                "label": "句式丰富",
                "score": 82,
                "note": "能使用礼貌疑问句和补充问题。",
            },
        ],
        "strengths": [
            "预订信息、房型和入住晚数一次说清，减少了沟通成本。",
            "主动确认早餐、交通和延迟退房，考虑得很周全。",
            "全程语气礼貌，使用了 Could you...? / Can I...? 等表达。",
        ],
        "improvements": [
            {
                "title": "被动语态：is included",
                "original": "Is the breakfast include in the room?",
                "better": "Is breakfast included in the room?",
                "reason": "早餐是“被包含”的，要用过去分词 included；泛指 breakfast 时不需要 the。",
            },
            {
                "title": "间接问句用陈述语序",
                "original": "Could you tell me where is the nearest subway station?",
                "better": "Could you tell me where the nearest subway station is?",
                "reason": "在 Could you tell me... 后面，间接问句用陈述语序：where + 主语 + is。",
            },
        ],
        "next_steps": [
            "练一次“确认信息”：重复关键数字和房型，确保双方理解一致。",
            "把 where is...? 改成 Could you tell me where ... is?，再练三遍。",
        ],
    },
    "standup": {
        "headline": "进展讲得清楚，时态和句子完整性再稳一点",
        "overview": "你能按“进展—风险—需要支持—备选方案”来组织周会汇报，信息有重点也有行动项。接下来重点打磨现在完成时和句子完整性，表达会更专业、更省力。",
        "scores": [
            {
                "key": "completeness",
                "label": "内容完整",
                "score": 88,
                "note": "进展、风险、支持和备选方案都有覆盖。",
            },
            {
                "key": "accuracy",
                "label": "表达准确",
                "score": 74,
                "note": "现在进行时与现在完成时需要再稳一点。",
            },
            {
                "key": "range",
                "label": "句式丰富",
                "score": 81,
                "note": "能使用时间、原因和条件句说明情况。",
            },
        ],
        "strengths": [
            "用测试数据和发布日期讲进展，信息具体、不空泛。",
            "提前说明 blocker 和对上线时间的影响，便于团队决策。",
            "最后给出了分阶段上线的备选方案，体现了 ownership。",
        ],
        "improvements": [
            {
                "title": "现在完成进行时更自然",
                "original": "This week I am working on",
                "better": "This week I've been working on",
                "reason": "描述从过去持续到现在的动作，用现在完成进行时更自然。",
            },
            {
                "title": "现在进行时别漏 be 动词",
                "original": "The design team still working on the payment page",
                "better": "The design team is still working on the payment page",
                "reason": "现在进行时要保持 be + doing 完整，主语后需要 is。",
            },
            {
                "title": "已完成并有影响：用现在完成时",
                "original": "We already tell the stakeholders about the delay",
                "better": "We've already told the stakeholders about the delay",
                "reason": "已经完成的动作并对现在有影响，用现在完成时更自然。",
            },
        ],
        "next_steps": [
            "下次周会先给结论：On track / At risk / Blocked，再补一句原因。",
            "把 The main blocker is ... 和 If that doesn't work, I'll ... 各练三遍。",
        ],
    },
}


def get_scenario(scenario_id: str) -> dict[str, Any] | None:
    scenario = SCENARIOS_BY_ID.get(scenario_id)
    return deepcopy(scenario) if scenario else None


def list_public_scenarios(*, demo: bool) -> list[dict[str, Any]]:
    """Return scenarios for the client without the hidden script in live mode."""

    result: list[dict[str, Any]] = []
    for scenario in SCENARIOS:
        item = deepcopy(scenario)
        if demo:
            steps = MOCK_STEPS[scenario["id"]]
            item["demo_steps"] = [
                {"sample_answer": step["sample_answer"]} for step in steps
            ]
            item["opening_audio_url"] = f"/static/audio/mock/{scenario['id']}-0.mp3"
        else:
            item["demo_steps"] = []
            item["opening_audio_url"] = None
        result.append(item)
    return result
