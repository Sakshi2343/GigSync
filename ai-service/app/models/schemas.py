"""
Request / response models (Pydantic). FastAPI uses them to validate input and
to generate the interactive API docs at /docs.

Field names use camelCase to match the JSON sent by the Node.js backend.
"""

import re
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator

TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class TimeBlock(BaseModel):
    recurrence: Literal["weekly", "once"] = "weekly"
    daysOfWeek: List[int] = Field(default_factory=list)
    date: Optional[str] = None
    endDate: Optional[str] = None
    validFrom: Optional[str] = None
    validUntil: Optional[str] = None
    startTime: str
    endTime: str

    @field_validator("startTime", "endTime")
    @classmethod
    def _time(cls, v: str) -> str:
        if not TIME_RE.match(v):
            raise ValueError("must be HH:mm")
        return v

    @field_validator("date", "endDate", "validFrom", "validUntil")
    @classmethod
    def _date(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and not DATE_RE.match(v):
            raise ValueError("must be YYYY-MM-DD")
        return v

    @field_validator("daysOfWeek")
    @classmethod
    def _days(cls, v: List[int]) -> List[int]:
        if any(d < 0 or d > 6 for d in v):
            raise ValueError("days must be 0 (Sunday) to 6 (Saturday)")
        return sorted(set(v))

    @model_validator(mode="after")
    def _shape(self):
        if self.recurrence == "once" and not self.date:
            raise ValueError("a one-off block needs a date")
        return self


class Commitment(TimeBlock):
    id: Optional[str] = None
    title: str = "Commitment"
    type: Literal["class", "lab", "exam", "other", "unavailable", "shift"] = "class"
    mandatory: bool = True
    jobId: Optional[str] = None


class ShiftIn(TimeBlock):
    id: str
    title: str = "Shift"
    spotsLeft: Optional[int] = None


class StudentIn(BaseModel):
    id: str
    name: Optional[str] = None
    skills: List[str] = Field(default_factory=list)
    profileText: str = ""
    educationLevel: str = "none"
    experienceMonths: int = 0
    certifications: List[str] = Field(default_factory=list)
    preferredCategories: List[str] = Field(default_factory=list)
    preferredLocations: List[str] = Field(default_factory=list)
    city: Optional[str] = None
    expectedHourlyRate: Optional[float] = None
    maxHoursPerWeek: Optional[float] = None
    maxTravelDistanceKm: Optional[float] = None
    commitments: List[Commitment] = Field(default_factory=list)
    availability: List[TimeBlock] = Field(default_factory=list)
    # Only used for employer-side candidate ranking (distance student <-> job)
    distanceKm: Optional[float] = None
    travelMinutes: Optional[float] = None


class JobIn(BaseModel):
    id: str
    title: str
    description: str = ""
    category: str = "other"
    requiredSkills: List[str] = Field(default_factory=list)
    preferredQualifications: List[str] = Field(default_factory=list)
    minEducationLevel: str = "none"
    minExperienceMonths: int = 0
    hourlyWage: Optional[float] = None
    isRemote: bool = False
    city: Optional[str] = None
    distanceKm: Optional[float] = None
    travelMinutes: Optional[float] = None
    shifts: List[ShiftIn] = Field(default_factory=list)


class MatchJobsRequest(BaseModel):
    student: StudentIn
    jobs: List[JobIn] = Field(default_factory=list, max_length=1000)
    weights: Optional[Dict[str, float]] = None
    referenceDate: Optional[str] = None
    includeExcluded: bool = True


class MatchCandidatesRequest(BaseModel):
    job: JobIn
    candidates: List[StudentIn] = Field(default_factory=list, max_length=1000)
    weights: Optional[Dict[str, float]] = None
    referenceDate: Optional[str] = None


class ScheduleCheckRequest(BaseModel):
    shift: TimeBlock
    commitments: List[Commitment] = Field(default_factory=list)
    referenceDate: Optional[str] = None


class ParseTextRequest(BaseModel):
    text: str = Field(min_length=1, max_length=200_000)


class JobExtractRequest(BaseModel):
    title: Optional[str] = ""
    description: str = Field(min_length=1, max_length=20_000)
