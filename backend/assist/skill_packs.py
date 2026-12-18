"""Content skill packs: the house recipe an AI client follows when it plans a course.

A pack is plain data, reviewed in a pull request like code. The MCP tools in `mcp_tools/skill_tools.py` read it to
(1) describe the recipe, (2) turn a topic into an empty course plan, and (3) check a draft lesson against the recipe.
The AI fills in the teaching; a person still approves everything. Nothing here touches students or the database.

Both packs sit next to the school and college subjects, they do not replace them: a new content kind is a new pack.
"""

# Minutes are the target length of one lesson, so a plan can add up the course hours.
PACKS = {
    "software-developer": {
        "title": "Programming and software developer",
        "tag": "Programming",
        "audience": "School students taking Computer Science (Class 9 to 12), college students (UG and PG) and anyone preparing for a developer job.",
        "tracks": [
            {"name": "Programming foundations (C++, Python, DSA)", "in_catalogue": True},
            {"name": "Full stack web (MERN)", "in_catalogue": True},
            {"name": "Data analysis and SQL", "in_catalogue": True},
            {"name": "AI engineering", "in_catalogue": True},
            {"name": "Git and working in a team", "in_catalogue": False},
            {"name": "Testing and debugging", "in_catalogue": False},
            {"name": "APIs and databases", "in_catalogue": False},
            {"name": "Interview and placement preparation", "in_catalogue": False},
        ],
        "levels": ["Beginner", "Intermediate", "Advanced"],
        "lesson_recipe": [
            {"type": "video", "minutes": 8, "purpose": "One idea, shown on a small example. Name the language and its version."},
            {"type": "notes", "minutes": 5, "purpose": "The same idea in text with a short code sample (a few lines), the common mistake and a one-line takeaway."},
            {"type": "quiz", "minutes": 5, "purpose": "Five questions: predict the output, spot the bug, pick the fix. Every question says why the wrong answers are wrong."},
            {"type": "custom", "minutes": 10, "purpose": "Practice in a sandboxed web bundle (HTML, CSS and JavaScript). Only where a bundle really helps."},
        ],
        "section_end": {"type": "quiz", "minutes": 10, "purpose": "Checkpoint quiz. The next section opens at 70% or more.", "unlock_min_score": 70},
        "course_end": "A small project the learner can show: a plan, steps and a checklist in notes (teacher marking comes later).",
        "quality_rules": [
            "Code samples are short, correct and checked by a person before approval.",
            "State the language and version the first time it appears.",
            "Teach one concept per lesson; split anything over 10 minutes.",
            "Every quiz question has a reason for the right answer.",
            "Use names and examples from everyday life in India, not only abroad.",
            "English is required; add Tamil titles where a Tamil medium learner would need them.",
        ],
        "safety": ["Practice runs only in the sandboxed bundle, never on our server.", "No real personal data in examples, and no real keys or passwords in code."],
    },
    "soft-skills": {
        "title": "Soft skills",
        "tag": "Soft Skills",
        "audience": "School students (Class 9 to 12), college students and job seekers.",
        "tracks": [
            {"name": "Speaking and listening", "in_catalogue": False},
            {"name": "Email, resume and professional writing", "in_catalogue": False},
            {"name": "Interview skills", "in_catalogue": False},
            {"name": "Teamwork and leadership", "in_catalogue": False},
            {"name": "Time management and study habits", "in_catalogue": False},
            {"name": "Critical thinking and aptitude", "in_catalogue": False},
            {"name": "Digital citizenship and online safety (school)", "in_catalogue": False},
        ],
        "levels": ["Beginner", "Intermediate", "Advanced"],
        "lesson_recipe": [
            {"type": "video", "minutes": 4, "purpose": "A short, realistic scene (a viva, a group task, an email to a manager) that shows the skill in use."},
            {"type": "notes", "minutes": 4, "purpose": "A checklist of what to do, one example of weak and strong wording, and a habit to try today."},
            {"type": "quiz", "minutes": 4, "purpose": "Scenario questions with 3 or more options. The 'why' explains the trade-off, not just right or wrong."},
        ],
        "section_end": {"type": "quiz", "minutes": 6, "purpose": "Short scenario check. No pass mark needed: the next section stays open.", "unlock_min_score": None},
        "course_end": "A 7-day habit challenge written in notes, with one small action a day.",
        "quality_rules": [
            "Scenarios fit the learner's age: school scenes for school students, workplace scenes for college and job seekers.",
            "Never label a learner's personality or give a character score. Skills can be practised and improved.",
            "No shaming or fake urgency in wording, and no streak guilt.",
            "Examples are inclusive and respectful of every region, language and background.",
            "Do not ask for personal stories in any activity; use made-up names in scenes.",
            "English is required; Tamil is welcome for scenes and checklists.",
        ],
        "safety": ["Scenarios involving bullying, harassment or mental health use calm, age-appropriate wording and point to a trusted adult."],
        "limits": ["There is no spoken or written submission type yet, so practice is by scenario quiz, checklist and a daily habit. Teacher-graded submissions are a later phase."],
    },
}

LEVEL_NAMES = {n for p in PACKS.values() for n in p["levels"]}


def get(pack_id):
    return PACKS.get(pack_id)
