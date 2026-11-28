"""
Secure CLI tool to create an Administrator account for GCU Navigate.
Usage:
    python create_admin.py --name "Admin Name" --email "admin@gardencity.university"
"""
import argparse
import getpass
import sys

from app.authentication.security import hash_password
from app.database.session import Base, SessionLocal, engine
from app.models.models import User


def main() -> int:
    parser = argparse.ArgumentParser(description="Create a GCU Navigate administrator account.")
    parser.add_argument("--name", required=True, help="Full name of the administrator")
    parser.add_argument("--email", required=True, help="Email address of the administrator")
    parser.add_argument("--password", required=False, help="Password (will prompt securely if omitted)")
    args = parser.parse_args()

    password = args.password or getpass.getpass("Enter administrator password (min 8 chars): ")
    if len(password) < 8:
        print("Error: Password must be at least 8 characters long.", file=sys.stderr)
        return 1

    email = args.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        print("Error: Invalid email address.", file=sys.stderr)
        return 1

    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.email == email).first()
        if existing:
            print(f"Error: User with email '{email}' already exists (role={existing.role}).", file=sys.stderr)
            return 1

        admin = User(
            full_name=args.name.strip(),
            email=email,
            password_hash=hash_password(password),
            role="admin",
            department="Campus Administration",
        )
        db.add(admin)
        db.commit()
        print(f"Administrator account created successfully for {email}.")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
