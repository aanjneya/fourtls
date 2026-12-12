"""Indexed terms and line-level reviews for buyers."""
from fastapi import APIRouter
from sqlmodel import select

from ..agents import amendments
from ..core.models import ContractAudit, ContractTerm
from ..core.store import session
from . import ok

router = APIRouter(prefix="/api/contracts")


@router.get("/amendments")
def draft_amendments(supplier_id: str | None = None):
    with session() as db:
        return ok(amendments.reports(db, supplier_id))


@router.get("/terms")
def terms(supplier_id: str | None = None):
    query = select(ContractTerm).order_by(ContractTerm.key)
    if supplier_id:
        query = query.where(ContractTerm.supplier_id == supplier_id)
    with session() as db:
        return ok(db.exec(query).all())


@router.get("/audits")
def audits(supplier_id: str | None = None, kind: str | None = None):
    query = select(ContractAudit).order_by(ContractAudit.po_number.desc(), ContractAudit.key)
    if supplier_id:
        query = query.where(ContractAudit.supplier_id == supplier_id)
    if kind:
        query = query.where(ContractAudit.kind == kind)
    with session() as db:
        return ok(db.exec(query).all())
