"""
Generates a SAMPLE resume PDF (fictional person) for testing the resume upload.

Usage: .venv/bin/python scripts/make_sample_resume.py ../docs/sample-resume.pdf
"""

import sys

from fpdf import FPDF

SAMPLE_LINES = [
    ("title", "ANANYA RAO"),
    ("text", "ananya.rao.sample@example.com | +91 98765 43210 | linkedin.com/in/ananya-rao-sample"),
    ("heading", "Summary"),
    ("text", "Second-year computer science student looking for flexible part-time work in tutoring, data entry or web development."),
    ("heading", "Education"),
    ("text", "B.Tech in Computer Science and Engineering"),
    ("text", "Pune Institute of Technology, 2023 - 2027, CGPA 8.4/10"),
    ("text", "Class 12 (Higher Secondary), Fergusson Junior College, 2023, 91%"),
    ("heading", "Experience"),
    ("text", "Maths Tutor - Bright Minds Tuition Centre"),
    ("text", "Jun 2024 - Present"),
    ("bullet", "Teach mathematics and physics to Class 9 and 10 students, 3 evenings a week."),
    ("bullet", "Prepared weekly worksheets in Google Sheets and tracked student progress."),
    ("text", "Data Entry Intern | Sahyadri Traders"),
    ("text", "May 2023 - Jul 2023"),
    ("bullet", "Entered and verified 2,000+ inventory records in MS Excel with high accuracy."),
    ("heading", "Projects"),
    ("text", "Campus Canteen Ordering App"),
    ("bullet", "Built with React, Node.js and MongoDB; REST APIs for menu and orders."),
    ("text", "Exam Timetable Planner"),
    ("bullet", "Python script that creates conflict-free study plans."),
    ("heading", "Skills"),
    ("text", "Languages: Python, JavaScript, Java, SQL"),
    ("text", "Web: React, HTML, CSS, Node.js, Express"),
    ("text", "Tools: Git, MS Excel, Canva, Figma"),
    ("text", "Soft skills: Communication, Teamwork, Time Management, Public Speaking"),
    ("heading", "Certifications"),
    ("bullet", "Google Data Analytics Certificate (Coursera)"),
    ("bullet", "Responsive Web Design - freeCodeCamp"),
    ("heading", "Languages"),
    ("text", "English, Hindi, Marathi"),
]


def build(path: str) -> None:
    pdf = FPDF()
    pdf.add_page()
    pdf.set_auto_page_break(True, margin=15)
    for kind, text in SAMPLE_LINES:
        if kind == "title":
            pdf.set_font("Helvetica", "B", 18)
            pdf.cell(0, 10, text, new_x="LMARGIN", new_y="NEXT")
        elif kind == "heading":
            pdf.ln(3)
            pdf.set_font("Helvetica", "B", 13)
            pdf.cell(0, 8, text, new_x="LMARGIN", new_y="NEXT")
        elif kind == "bullet":
            pdf.set_font("Helvetica", "", 10.5)
            pdf.multi_cell(0, 6, f"- {text}", new_x="LMARGIN", new_y="NEXT")
        else:
            pdf.set_font("Helvetica", "", 10.5)
            pdf.multi_cell(0, 6, text, new_x="LMARGIN", new_y="NEXT")
    pdf.output(path)


if __name__ == "__main__":
    build(sys.argv[1] if len(sys.argv) > 1 else "sample-resume.pdf")
    print("written", sys.argv[1] if len(sys.argv) > 1 else "sample-resume.pdf")
