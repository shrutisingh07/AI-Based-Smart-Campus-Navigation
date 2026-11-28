from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship
from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(30), nullable=False, default="student")  # 'student' or 'admin'
    department = Column(String(120), nullable=True, default="")
    student_id_code = Column(String(60), nullable=True, default="")
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    favorites = relationship("FavoriteLocation", back_populates="user", cascade="all, delete-orphan")
    navigation_history = relationship("NavigationHistory", back_populates="user", cascade="all, delete-orphan")
    search_history = relationship("SearchHistory", back_populates="user", cascade="all, delete-orphan")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token_hash = Column(String(128), nullable=False, index=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class CampusLocation(Base):
    __tablename__ = "campus_locations"

    id = Column(Integer, primary_key=True, index=True)
    location_id = Column(String(40), unique=True, nullable=False, index=True)
    signboard_no = Column(Integer, nullable=True)
    location_name = Column(String(200), nullable=False, index=True)
    category = Column(String(100), nullable=False, index=True)
    subcategory = Column(String(120), nullable=True, default="")
    building_block = Column(String(120), nullable=True, default="")
    floor = Column(String(60), nullable=True, default="")
    room_number = Column(String(60), nullable=True, default="")
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    coordinate_source = Column(String(120), nullable=True, default="")
    coordinate_status = Column(String(80), nullable=False, default="Coordinate pending")
    notes = Column(Text, nullable=True, default="")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class CampusPath(Base):
    __tablename__ = "campus_paths"

    id = Column(Integer, primary_key=True, index=True)
    path_id = Column(String(40), unique=True, nullable=False, index=True)
    from_location_id = Column(String(40), ForeignKey("campus_locations.location_id", ondelete="CASCADE"), nullable=False, index=True)
    from_location_name = Column(String(200), nullable=False)
    to_location_id = Column(String(40), ForeignKey("campus_locations.location_id", ondelete="CASCADE"), nullable=False, index=True)
    to_location_name = Column(String(200), nullable=False)
    distance_m = Column(Float, nullable=True)
    path_type = Column(String(80), nullable=False, default="Walkway")
    bidirectional = Column(Boolean, nullable=False, default=True)
    accessible = Column(Boolean, nullable=False, default=True)
    estimated_walking_time_min = Column(Float, nullable=True)
    survey_status = Column(String(40), nullable=False, default="Pending")  # 'Verified' or 'Pending'
    notes = Column(Text, nullable=True, default="")
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class FavoriteLocation(Base):
    __tablename__ = "favorite_locations"
    __table_args__ = (UniqueConstraint("user_id", "location_id", name="uq_user_fav_loc"),)

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    location_id = Column(String(40), ForeignKey("campus_locations.location_id", ondelete="CASCADE"), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="favorites")


class NavigationHistory(Base):
    __tablename__ = "navigation_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    from_location_id = Column(String(40), nullable=False)
    to_location_id = Column(String(40), nullable=False)
    from_name = Column(String(200), nullable=False)
    to_name = Column(String(200), nullable=False)
    algorithm_used = Column(String(40), nullable=False, default="A*")
    dataset_mode = Column(String(40), nullable=False, default="verified")
    total_distance_m = Column(Float, nullable=True)
    estimated_time_min = Column(Float, nullable=True)
    route_found = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="navigation_history")


class SearchHistory(Base):
    __tablename__ = "search_history"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    query = Column(String(255), nullable=False)
    selected_location_id = Column(String(40), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="search_history")
