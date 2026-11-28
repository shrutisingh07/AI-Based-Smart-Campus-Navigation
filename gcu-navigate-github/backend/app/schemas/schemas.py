from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field, field_validator


# --- Authentication & User ---
class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    department: Optional[str] = ""
    student_id_code: Optional[str] = ""

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        val = v.strip().lower()
        if "@" not in val or "." not in val.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return val


class LoginRequest(BaseModel):
    email: str
    password: str

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class BootstrapAdminRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    bootstrap_secret: Optional[str] = ""

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        val = v.strip().lower()
        if "@" not in val or "." not in val.split("@")[-1]:
            raise ValueError("Please provide a valid email address.")
        return val


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    department: Optional[str] = Field(None, max_length=120)
    student_id_code: Optional[str] = Field(None, max_length=60)


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    department: Optional[str] = ""
    student_id_code: Optional[str] = ""
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# --- Campus Locations & Paths ---
class LocationBase(BaseModel):
    location_id: str = Field(..., min_length=2, max_length=40)
    signboard_no: Optional[int] = None
    location_name: str = Field(..., min_length=2, max_length=200)
    category: str = Field(..., min_length=2, max_length=100)
    subcategory: Optional[str] = ""
    building_block: Optional[str] = ""
    floor: Optional[str] = ""
    room_number: Optional[str] = ""
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    coordinate_source: Optional[str] = ""
    coordinate_status: str = "Coordinate pending"
    notes: Optional[str] = ""

    @field_validator("latitude")
    @classmethod
    def check_lat(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and not (-90.0 <= v <= 90.0):
            raise ValueError("Latitude must be between -90 and 90.")
        return v

    @field_validator("longitude")
    @classmethod
    def check_lon(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and not (-180.0 <= v <= 180.0):
            raise ValueError("Longitude must be between -180 and 180.")
        return v


class LocationCreate(LocationBase):
    pass


class LocationUpdate(BaseModel):
    signboard_no: Optional[int] = None
    location_name: Optional[str] = Field(None, min_length=2, max_length=200)
    category: Optional[str] = None
    subcategory: Optional[str] = None
    building_block: Optional[str] = None
    floor: Optional[str] = None
    room_number: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    coordinate_source: Optional[str] = None
    coordinate_status: Optional[str] = None
    notes: Optional[str] = None


class LocationOut(LocationBase):
    id: int
    dashboard_category: str
    has_coordinates: bool
    updated_at: datetime

    model_config = {"from_attributes": True}


class PathBase(BaseModel):
    path_id: str = Field(..., min_length=2, max_length=40)
    from_location_id: str
    from_location_name: Optional[str] = ""
    to_location_id: str
    to_location_name: Optional[str] = ""
    distance_m: Optional[float] = Field(None, ge=0)
    path_type: str = "Walkway"
    bidirectional: bool = True
    accessible: bool = True
    estimated_walking_time_min: Optional[float] = Field(None, ge=0)
    survey_status: Literal["Verified", "Pending"] = "Pending"
    notes: Optional[str] = ""


class PathCreate(PathBase):
    pass


class PathUpdate(BaseModel):
    from_location_id: Optional[str] = None
    to_location_id: Optional[str] = None
    distance_m: Optional[float] = Field(None, ge=0)
    path_type: Optional[str] = None
    bidirectional: Optional[bool] = None
    accessible: Optional[bool] = None
    estimated_walking_time_min: Optional[float] = Field(None, ge=0)
    survey_status: Optional[Literal["Verified", "Pending"]] = None
    notes: Optional[str] = None


class PathOut(PathBase):
    id: int
    updated_at: datetime

    model_config = {"from_attributes": True}


# --- Navigation & Algorithm Comparison ---
class NavigationRequest(BaseModel):
    from_location_id: str
    to_location_id: str
    algorithm: Literal["A*", "SPFA"] = "A*"
    accessible_only: bool = False
    dataset_mode: Literal["verified", "demo"] = "verified"
    include_pending_candidates: bool = True


class ComparisonRequest(BaseModel):
    from_location_id: str
    to_location_id: str
    accessible_only: bool = False
    dataset_mode: Literal["verified", "demo"] = "verified"
    include_pending_candidates: bool = True


class AssistantQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=500)
    current_location_id: Optional[str] = None


class SearchHistoryCreate(BaseModel):
    query: str
    selected_location_id: Optional[str] = None


class DatasetImportConfirmRequest(BaseModel):
    sheet_type: Literal["locations", "paths", "workbook"]
    locations: list[dict[str, Any]] = []
    paths: list[dict[str, Any]] = []
    replace_existing: bool = False
