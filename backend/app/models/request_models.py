from pydantic import BaseModel, Field
from typing import List, Optional

class RecommendationRequest(BaseModel):
    subjects: List[str]
    interest: List[str]

class ExamDetails(BaseModel):
    # Existing fields (keep for backward compatibility)
    name: str
    month: Optional[str] = None
    deadline: Optional[str] = None
    fee: Optional[str] = None

    # Extended fields (may be missing in older data)
    required_subjects: Optional[List[str]] = None
    required_documents: Optional[List[str]] = None
    summary: Optional[str] = None
    reg_date: Optional[str] = None
    writing_date: Optional[str] = None
    registration_procedure: Optional[List[str]] = None
    portalUrl: Optional[str] = None
    notes: Optional[str] = None


class ProgramResponse(BaseModel):
    id: str
    name: str
    university: str
    faculty: str
    duration: str
    requiresConcours: bool
    portalUrl: str
    descriptions: Optional[str] = None
    degree_obtained: Optional[str] = None
    tuition_fee_xaf: Optional[float] = None
    examDetails: Optional[ExamDetails] = None
    score: float
    careers: List[str]

class CertificationResponse(BaseModel):
    id: int
    title: str
    provider: str
    url: str

class BookResponse(BaseModel):
    id: int
    title: str
    author: str
    url: str

class RecommendationResponse(BaseModel):
    programs: List[ProgramResponse]
    certifications: List[CertificationResponse]
    books: List[BookResponse]


class SkillItem(BaseModel):
    id: str
    name: Optional[str] = None
    level: Optional[str] = "Intermediate"

class SkillGapPreferences(BaseModel):
    workMode: Optional[str] = "all"
    preferredCity: Optional[str] = "Douala"
    budgetType: Optional[str] = "all"
    targetDirection: Optional[str] = "all"
    goal: Optional[str] = "job_ready"

class SkillGapRequest(BaseModel):
    # Tier 1 track-first inputs (all optional/defaulted for zero-skill & legacy callers)
    starting_level: Optional[str] = "beginner"  # beginner | switcher | practicing
    selected_paths: List[str] = Field(default_factory=list)
    interest_keywords: List[str] = Field(default_factory=list)
    skills: List[SkillItem] = Field(default_factory=list)
    goal: Optional[str] = "job_ready"  # job_ready | internship | remote_income | practical_trade | career_switch
    weekly_hours: Optional[int] = 8
    preferences: Optional[SkillGapPreferences] = None

class DeepenTrackRequest(BaseModel):
    track_id: str
    industry_domain: Optional[str] = "general"  # finance | healthcare | transport | agriculture | telecom | ecommerce | hospitality | general
    background: Optional[str] = ""
    weekly_hours: Optional[int] = 8
    city: Optional[str] = "Douala"
    budget: Optional[str] = "all"  # all | free_only
    device: Optional[str] = "laptop"  # smartphone | laptop
    skills: List[SkillItem] = Field(default_factory=list)
