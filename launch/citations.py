"""Small independent check of Walter's decision citation retrieval in memory."""
from datetime import datetime, timezone
from sqlmodel import Session, create_engine
from backend.agents.planner_evidence import read_source
from backend.core.models import Document

engine = create_engine("sqlite://")
Document.__table__.create(engine)
quote = "Proposed increase of six percent"
proof = {"path": "news/example.txt", "quote": quote}
with Session(engine) as db:
    assert read_source(db, proof)["excerpt"] is None
    assert read_source(db, {"quote": quote})["excerpt"] is None
    assert read_source(db, dict(proof, quote="six"))["excerpt"] is None
    db.add(Document(path="news/example.txt#1", text="Other unrelated text"))
    db.add(Document(path="news/example.txt#2", title="Supplier proposal",
                    text=("Intro " * 60) + "Proposed increase\nof six percent" + (" more details" * 50),
                    published_at=datetime(2026, 12, 11, tzinfo=timezone.utc)))
    db.commit()
    item = read_source(db, proof)
    assert item["title"] == "Supplier proposal" and item["published"] == "2026-12-11"
    assert quote in item["excerpt"] and item["excerpt"][0] == item["excerpt"][-1] == "…"
    db.add(Document(path="news/example.txt#3", text="Another proposal. " + quote))
    db.commit()
    assert read_source(db, proof)["excerpt"] is None
    print("Matched unique document, retained nearby source text, withheld missing and ambiguous citations.")
