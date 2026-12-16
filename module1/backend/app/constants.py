ALLOWED_ORIGIN = ["http://localhost:5173", "http://localhost:5174"]

SUBJECTS: list[str] = [
    # Department and computing history
    "the first time anyone at Blindern touched a computer",
    "a punch card dropped on the floor in the wrong order",
    "Simula and the invention of object-oriented programming in Oslo",
    "a floppy disk that holds an entire thesis",
    "the day the departmental server went down before a deadline",
    "waiting in line for the only free terminal",
    "learning to program in 1976",
    "learning to program in 2026",
    "a 50th anniversary party for a university department",
    "the last person to leave the computer lab at night",
    # Student life, then and now
    "an exam you are certain you failed",
    "a group project where one person does everything",
    "a lecture that starts at 8:15 in January",
    "the weekly search for a free seat in the reading room",
    "a lost USB stick with the only copy of an assignment",
    "the longest queue in the university canteen",
    "a professor who answers every question with another question",
    "a thesis supervisor who is on research leave",
    "the stress of choosing a master's specialization",
    "a student who has never missed a lecture but never spoken in one",
    # Oslo
    "the metro ride to Blindern in a snowstorm",
    "a Norwegian winter with no daylight",
    "17 May with a hangover from the night before",
    "a bicycle stolen outside the student housing",
    "a Friday afternoon in Frognerparken",
    "the first sunny day of spring in Oslo",
    "a dugnad that nobody wants to attend",
    # Everyday, but specific
    "a password that must contain a capital letter, a number and a hint of regret",
    "the password reset email that never arrives",
    "a printer that works for everyone except you",
    "a wifi connection that drops exactly when you press send",
    "an update that refuses to finish at 97 percent",
    "a calendar invite with no agenda",
    "a meeting that could have been a sentence",
    "a lost glove found on a radiator",
    # Odd, playful, timeless
    "a robot learning to appreciate waffles",
    "the secret life of a university vending machine",
    "what a seagull thinks about all day",
    "the last working payphone",
    "a very polite argument about where the line begins",
    "advice for someone who starts their degree tomorrow",
    "advice for someone who finished their degree thirty years ago",
]

ALLOWED_TASKS: dict[str, dict[str, object]] = {
    "poem": {
        "effort_label": "Tiny effort",
        "instruction": "Write a short poem about",
        "prompt": (
            "Write a short rhyming poem of 8 to 12 lines about the following "
            "subject. Give it a title.\n\nSubject: {subject}"
        ),
        "max_output_tokens": 300,
    },
    "email": {
        "effort_label": "Easy effort",
        "instruction": "Draft an email about",
        "prompt": (
            "Draft an email about the following subject. Include a subject "
            "line, greeting, concise body, and closing. Match the tone to "
            "the subject, and keep it believable.\n\nSubject: {subject}"
        ),
        "max_output_tokens": 500,
    },
    "explain": {
        "effort_label": "Light effort",
        "instruction": "Explain to a curious 10-year-old",
        "prompt": (
            "Explain the following subject to a curious 10-year-old, using "
            "plain words and one everyday comparison. If the subject is "
            "silly, play along.\n\nSubject: {subject}"
        ),
        "max_output_tokens": 700,
    },
    "ideas": {
        "effort_label": "Medium effort",
        "instruction": "What are some ideas for",
        "prompt": (
            "Provide ten distinct ideas related to the following subject. "
            "Give each idea a short explanation, and avoid obvious "
            "suggestions.\n\nSubject: {subject}"
        ),
        "max_output_tokens": 1_200,
    },
    "report": {
        "effort_label": "Heavy effort",
        "instruction": "Write a detailed report about",
        "prompt": (
            "Write a detailed, structured report of approximately 3,000 "
            "words about the following subject. Include a title, "
            "introduction, clear section headings, a conclusion, and a "
            "short limitations section. Do not invent sources, citations, "
            "statistics, or research. If factual support would normally "
            "require a source, describe it generally rather than inventing "
            "one.\n\nSubject: {subject}"
        ),
        "max_output_tokens": 5_000,
    },
}

MODEL_NAME = "gpt-6-astra"


BUCKET_NAME = "generated-content"


IMPACT_ESTIMATION_METHOD = (
    "EcoLogits 0.12.0; provider=openai; electricity_mix_zone=NOR; "
    "estimates are ranges; lower precision warning may apply"
)


# Fan speed in percent. The fan idles at the default and runs at the speed
# matching the task's effort_label while a prompt is waiting for its response.
FAN_DEFAULT_PERCENT = 10

FAN_SPEED_BY_EFFORT: dict[str, int] = {
    "Tiny effort": 50,
    "Easy effort": 62,
    "Light effort": 75,
    "Medium effort": 88,
    "Heavy effort": 100,
}
