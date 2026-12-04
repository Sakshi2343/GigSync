"""
Skill taxonomy used for skill extraction and matching.

Each canonical skill belongs to a GROUP and has ALIASES (other ways people
write it). This lets us:
  * recognise "ReactJS", "React.js" and "react" as the same skill,
  * give partial credit for RELATED skills (same group, e.g. "flask" when a
    job asks for "django").

This is a hand-built knowledge base (a classic NLP technique), not a trained
model. Add skills here to improve extraction.

`STRICT` skills are short/ambiguous words ("c", "r", "go") that are only
accepted when they appear in a resume's Skills section, never in free text.
"""

from typing import Dict, List, Set

# group -> {canonical skill: [aliases]}
TAXONOMY: Dict[str, Dict[str, List[str]]] = {
    "programming": {
        "python": ["python3"],
        "java": ["core java"],
        "javascript": ["js", "es6", "ecmascript"],
        "typescript": ["ts"],
        "c": [],
        "c++": ["cpp", "c plus plus"],
        "c#": ["c sharp", "csharp"],
        "go": ["golang"],
        "rust": [],
        "kotlin": [],
        "swift": [],
        "php": [],
        "ruby": [],
        "r": [],
        "matlab": [],
        "dart": [],
        "sql": ["structured query language"],
        "data structures": ["dsa", "data structures and algorithms"],
        "object oriented programming": ["oop", "oops"],
    },
    "web": {
        "html": ["html5"],
        "css": ["css3"],
        "react": ["reactjs", "react.js"],
        "angular": ["angularjs"],
        "vue": ["vue.js", "vuejs"],
        "node.js": ["nodejs", "node js", "node"],
        "express": ["express.js", "expressjs"],
        "next.js": ["nextjs"],
        "django": [],
        "flask": [],
        "fastapi": [],
        "spring boot": ["spring"],
        "tailwind css": ["tailwind", "tailwindcss"],
        "bootstrap": [],
        "jquery": [],
        "rest api": ["rest apis", "restful api", "restful apis", "rest"],
        "graphql": [],
        "wordpress": [],
        "web development": ["web dev", "full stack development", "frontend development", "backend development"],
    },
    "data": {
        "data analysis": ["data analytics", "analytics"],
        "excel": ["ms excel", "microsoft excel", "advanced excel", "spreadsheets"],
        "google sheets": [],
        "power bi": ["powerbi"],
        "tableau": [],
        "pandas": [],
        "numpy": [],
        "machine learning": ["ml"],
        "deep learning": ["dl"],
        "natural language processing": ["nlp"],
        "statistics": ["statistical analysis"],
        "data visualization": ["data visualisation"],
        "data entry": ["typing data entry"],
    },
    "databases": {
        "mongodb": ["mongo"],
        "mysql": [],
        "postgresql": ["postgres"],
        "sqlite": [],
        "firebase": [],
        "redis": [],
        "oracle database": ["oracle db"],
    },
    "devops": {
        "git": [],
        "github": [],
        "docker": [],
        "kubernetes": ["k8s"],
        "aws": ["amazon web services"],
        "azure": ["microsoft azure"],
        "google cloud": ["gcp"],
        "linux": ["ubuntu"],
        "ci/cd": ["continuous integration"],
    },
    "mobile": {
        "android development": ["android"],
        "ios development": ["ios"],
        "flutter": [],
        "react native": [],
    },
    "design": {
        "graphic design": ["graphic designing"],
        "figma": [],
        "adobe photoshop": ["photoshop"],
        "adobe illustrator": ["illustrator"],
        "canva": [],
        "ui/ux design": ["ui/ux", "ui ux", "ux design", "ui design", "user experience design", "user interface design"],
        "video editing": ["video editor"],
        "adobe premiere pro": ["premiere pro", "premiere"],
        "photography": [],
        "animation": ["motion graphics"],
        "blender": [],
    },
    "content": {
        "content writing": ["content writer", "article writing"],
        "copywriting": [],
        "blogging": [],
        "proofreading": [],
        "editing": [],
        "translation": ["translator"],
        "technical writing": [],
        "seo": ["search engine optimization", "search engine optimisation"],
        "social media marketing": ["smm"],
        "digital marketing": ["online marketing"],
        "email marketing": [],
        "social media management": ["social media handling", "instagram management"],
    },
    "sales_service": {
        "customer service": ["customer support", "customer care", "client service", "customer handling"],
        "sales": ["selling", "sales skills"],
        "retail": ["retail sales", "store operations"],
        "cash handling": ["cashier", "billing"],
        "pos systems": ["pos", "point of sale"],
        "inventory management": ["stock management", "inventory"],
        "merchandising": ["visual merchandising"],
        "telemarketing": ["cold calling", "tele calling", "telecalling"],
        "crm": ["salesforce", "hubspot"],
        "lead generation": [],
    },
    "hospitality": {
        "food preparation": ["food prep", "kitchen assistance"],
        "food safety": ["food hygiene"],
        "barista": ["coffee making"],
        "cooking": ["culinary"],
        "food service": ["serving", "waiter", "waitress", "table service"],
        "hospitality": [],
        "housekeeping": [],
        "front desk": ["reception", "receptionist"],
        "event management": ["event planning", "event coordination", "event organising", "event organizing"],
        "catering": [],
    },
    "logistics": {
        "delivery": ["last mile delivery", "food delivery", "parcel delivery"],
        "driving": ["driving licence", "driving license", "four wheeler driving"],
        "two-wheeler driving": ["two wheeler", "bike riding", "two-wheeler", "motorcycle"],
        "warehouse operations": ["warehousing", "warehouse"],
        "packing": ["packaging"],
        "logistics": ["supply chain"],
        "navigation": ["google maps navigation"],
    },
    "education": {
        "tutoring": ["tutor", "home tuition", "tuition"],
        "teaching": ["teacher"],
        "mentoring": ["mentor"],
        "mathematics": ["maths", "math"],
        "physics": [],
        "chemistry": [],
        "biology": [],
        "english": ["spoken english", "english language"],
        "coaching": [],
        "curriculum design": ["lesson planning"],
    },
    "office": {
        "microsoft office": ["ms office", "ms-office", "office 365", "microsoft 365"],
        "microsoft word": ["ms word"],
        "powerpoint": ["ms powerpoint", "presentations"],
        "typing": ["fast typing", "touch typing"],
        "documentation": [],
        "scheduling": ["calendar management"],
        "bookkeeping": [],
        "accounting": ["accounts"],
        "tally": ["tally erp", "tally prime"],
    },
    "research": {
        "research": ["research skills"],
        "literature review": [],
        "survey design": ["surveys"],
        "report writing": [],
        "lab skills": ["laboratory skills"],
        "spss": [],
    },
    "soft": {
        "communication": ["communication skills", "verbal communication", "written communication"],
        "teamwork": ["team work", "team player", "collaboration"],
        "leadership": [],
        "time management": [],
        "problem solving": ["problem-solving"],
        "multitasking": ["multi-tasking"],
        "attention to detail": ["detail oriented", "detail-oriented"],
        "adaptability": [],
        "negotiation": [],
        "public speaking": [],
        "organisation": ["organization skills", "organisational skills", "organizational skills"],
    },
    "languages": {
        "hindi": [],
        "marathi": [],
        "tamil": [],
        "telugu": [],
        "kannada": [],
        "bengali": [],
        "gujarati": [],
        "punjabi": [],
        "french": [],
        "german": [],
        "spanish": [],
    },
}

STRICT: Set[str] = {
    "c", "r", "go", "ts", "js", "ml", "dl", "pos", "rest", "node", "ios", "spring", "math",
    "inventory", "editing", "serving", "accounts", "presentations", "mentor", "surveys",
    "delivery", "premiere", "analytics", "reception",
}

# Cross-group relations that groups alone would miss.
EXTRA_RELATED: Dict[str, Set[str]] = {
    "react": {"javascript", "typescript"},
    "angular": {"javascript", "typescript"},
    "vue": {"javascript"},
    "node.js": {"javascript", "typescript"},
    "express": {"javascript", "node.js"},
    "next.js": {"javascript", "react"},
    "django": {"python"},
    "flask": {"python"},
    "fastapi": {"python"},
    "pandas": {"python"},
    "numpy": {"python"},
    "machine learning": {"python"},
    "spring boot": {"java"},
    "android development": {"java", "kotlin"},
    "ios development": {"swift"},
    "flutter": {"dart"},
    "react native": {"react", "javascript"},
    "sql": {"mysql", "postgresql", "sqlite"},
    "mysql": {"sql"},
    "postgresql": {"sql"},
    "excel": {"google sheets", "data entry", "microsoft office"},
    "data entry": {"typing", "excel"},
    "tutoring": {"teaching", "mentoring"},
    "teaching": {"tutoring"},
    "barista": {"food service", "customer service"},
    "food service": {"customer service", "hospitality"},
    "retail": {"customer service", "sales", "cash handling"},
    "cash handling": {"pos systems", "retail"},
    "social media marketing": {"social media management", "digital marketing", "content writing"},
    "graphic design": {"canva", "adobe photoshop", "figma"},
    "delivery": {"two-wheeler driving", "navigation"},
    "event management": {"hospitality", "communication"},
}

# Groups where "same group" is too broad to imply relatedness.
NO_GROUP_RELATION = {"soft", "languages", "education"}

# ---------------------------------------------------------------------------
# Derived lookup tables
# ---------------------------------------------------------------------------

CANONICAL_TO_GROUP: Dict[str, str] = {}
ALIAS_TO_CANONICAL: Dict[str, str] = {}

for _group, _skills in TAXONOMY.items():
    for _canonical, _aliases in _skills.items():
        CANONICAL_TO_GROUP[_canonical] = _group
        ALIAS_TO_CANONICAL[_canonical] = _canonical
        for _alias in _aliases:
            ALIAS_TO_CANONICAL[_alias.lower()] = _canonical


def canonical(skill: str) -> str:
    """Map any spelling to its canonical name (unknown skills are just cleaned)."""
    key = " ".join(skill.lower().strip().split())
    return ALIAS_TO_CANONICAL.get(key, key)


def is_known(skill: str) -> bool:
    return canonical(skill) in CANONICAL_TO_GROUP


def are_related(a: str, b: str) -> bool:
    """True if two canonical skills are related (but not identical)."""
    if a == b:
        return False
    if b in EXTRA_RELATED.get(a, set()) or a in EXTRA_RELATED.get(b, set()):
        return True
    ga, gb = CANONICAL_TO_GROUP.get(a), CANONICAL_TO_GROUP.get(b)
    return ga is not None and ga == gb and ga not in NO_GROUP_RELATION
