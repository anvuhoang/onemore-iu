"""Persistent fabric inventory, independent of the competition solver."""
import json
import sqlite3
import uuid
from contextlib import closing
from pathlib import Path
from typing import Literal
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from .schemas import Instance
from solver.baseline import solve
from solver.checker import validate
import time
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

class Remnant(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    material: str = Field(min_length=1,max_length=100)
    color: str = Field(max_length=80)
    location: str = Field(max_length=100)
    length: int = Field(gt=0, le=6000)
    width: int = Field(gt=0, le=1500)
    source: str = Field(max_length=200)

class SearchRequest(BaseModel):
    instance: Instance
    requested: int = Field(ge=1, le=500)
    material: str = Field(default="", max_length=100)
    color: str = Field(default="", max_length=80)

class Offcut(BaseModel):
    length: int = Field(gt=0, le=6000)
    width: int = Field(gt=0, le=1500)
    location: str = Field(default="", max_length=100)

class Allocation(BaseModel):
    remnant_id: str
    products: int = Field(ge=1, le=500)
    placements: list[dict] = Field(max_length=20000)

class ReserveRequest(BaseModel):
    instance: Instance
    allocations: list[Allocation] = Field(min_length=1, max_length=100)

class Change(BaseModel):
    status: Literal["available","reserved","used"]

def plan_allocation(matches: list[dict], requested: int) -> dict:
    """Choose remnants, each at most once, to reach the demand with the least fabric.

    0/1 knapsack over product counts (capped at the demand): among subsets that
    reach the demand, minimise total remnant area, then the number of remnants.
    If the demand cannot be reached, maximise products first. Exact for the
    per-remnant counts found by search; those counts are themselves heuristic.
    """
    pool = [m for m in matches if m["products"] > 0]
    # best[k] = (area, pieces, chosen indexes) for exactly k capped products
    best: list[tuple | None] = [None] * (requested + 1)
    best[0] = (0, 0, ())
    for i, m in enumerate(pool):
        a = m["remnant"]["length"] * m["remnant"]["width"]
        nxt = list(best)
        for k, cur in enumerate(best):
            if cur is None:
                continue
            nk = min(requested, k + m["products"])
            cand = (cur[0] + a, cur[1] + 1, cur[2] + (i,))
            if nxt[nk] is None or cand[:2] < nxt[nk][:2]:
                nxt[nk] = cand
        best = nxt
    reached = max(k for k, v in enumerate(best) if v is not None)
    total_area, _, chosen = best[reached]
    picks = sorted((pool[i] for i in chosen), key=lambda m: -m["products"])
    allocations, remaining = [], requested
    for m in picks:
        take = min(m["products"], remaining)
        allocations.append({"remnant_id": m["remnant"]["id"], "products": take})
        remaining -= take
    return {"allocations": allocations, "products": requested - remaining,
            "shortfall": remaining, "area": total_area}


def _placed_region(pattern: dict, placements: list[dict]):
    pieces = {p["id"]: p for p in pattern["pieces"]}
    shapes = []
    for row in placements:
        piece = pieces[row["piece_id"]]
        if "radius" in piece:
            shapes.append(Point(row["center"]).buffer(piece["radius"]))
        else:
            shapes.append(Polygon(row["vertices"]))
    return unary_union(shapes)


def _offcut_fits_free_corner(length, width, parent_l, parent_w, used) -> bool:
    """True if a length x width rectangle (either orientation) sits in a corner
    of the parent without overlapping the cut region. Leftovers that are not
    at a corner are rejected, which errs on the side of caution."""
    for a, b in ((length, width), (width, length)):
        if a > parent_l or b > parent_w:
            continue
        for x in (0, parent_l - a):
            for y in (0, parent_w - b):
                if box(x, y, x + a, y + b).intersection(used).area <= 1e-6:
                    return True
    return False


def remnant_router(path: Path):
    router=APIRouter(prefix="/api/v1/remnants")
    path.parent.mkdir(parents=True,exist_ok=True)
    def connect():
        con=sqlite3.connect(path)
        con.row_factory=sqlite3.Row
        return con
    with closing(connect()) as con:
        con.execute("""CREATE TABLE IF NOT EXISTS remnants (
            id TEXT PRIMARY KEY, name TEXT, material TEXT, color TEXT, location TEXT,
            length INTEGER, width INTEGER, source TEXT, status TEXT, parent_id TEXT)""")
        columns = {row["name"] for row in con.execute("PRAGMA table_info(remnants)")}
        if "parent_id" not in columns:  # databases created before offcut lineage
            con.execute("ALTER TABLE remnants ADD COLUMN parent_id TEXT")
        if "layout" not in columns:  # checked cutting layout stored on reservation
            con.execute("ALTER TABLE remnants ADD COLUMN layout TEXT")
        con.commit()
    def insert(con, record):
        con.execute("""INSERT INTO remnants (id,name,material,color,location,length,width,source,status,parent_id)
            VALUES (:id,:name,:material,:color,:location,:length,:width,:source,:status,:parent_id)""", record)
    def public(row):
        data = dict(row)
        data["has_layout"] = data.pop("layout", None) is not None
        return data
    @router.get("")
    def list_remnants():
        with closing(connect()) as con:
            return [public(row) for row in con.execute("SELECT * FROM remnants ORDER BY rowid DESC")]
    @router.post("/search")
    def search_remnants(body: SearchRequest):
        # Each stored remnant is evaluated independently, with the actual rigid
        # geometry checked after the conservative bounding-box construction.
        pattern = body.instance.model_dump(mode="json", exclude_none=True)
        if any("vertices" in piece and not Polygon(piece["vertices"]).is_valid for piece in pattern["pieces"]):
            raise HTTPException(422, "Rập chứa đa giác tự cắt hoặc suy biến.")
        material = body.material.strip().casefold()
        color = body.color.strip().casefold()
        with closing(connect()) as con:
            candidates = [public(r) for r in con.execute(
                "SELECT * FROM remnants WHERE status='available' ORDER BY rowid DESC"
            )]
        candidates = [r for r in candidates if material in r["material"].casefold()
                      and color in r["color"].casefold()]
        if len(candidates) > 100:
            raise HTTPException(422, "Có hơn 100 mảnh phù hợp. Hãy lọc chất liệu hoặc màu cụ thể hơn.")
        result = []
        for remnant in candidates:
            instance = {**pattern, "L": remnant["length"], "W": remnant["width"]}
            placements = solve(instance, time.monotonic() + 1.0)
            # Count complete sets only and retain a concrete plan up to demand.
            report = validate(instance, placements)
            if not report["valid"]:
                raise HTTPException(500, "Không xác minh được một phương án tìm vải.")
            count = min(report["n"], body.requested)
            if count:
                selected = [row for row in placements if row["set_id"] <= count]
                result.append({"remnant": remnant, "products": count, "placements": selected})
        result.sort(key=lambda r: (-r["products"], r["remnant"]["length"] * r["remnant"]["width"]))
        return {"results": result, "searched": len(candidates), "requested": body.requested,
                "plan": plan_allocation(result, body.requested)}

    @router.get("/{remnant_id}")
    def read_remnant(remnant_id: str):
        with closing(connect()) as con:
            row=con.execute("SELECT * FROM remnants WHERE id=?", (remnant_id,)).fetchone()
            if row is None:
                raise HTTPException(404,"Không tìm thấy mảnh vải")
            return public(row)
    @router.post("",status_code=201)
    def create_remnant(body: Remnant):
        record={"id":uuid.uuid4().hex,**body.model_dump(),"status":"available","parent_id":None}
        with closing(connect()) as con:
            insert(con, record)
            con.commit()
        return {**record, "has_layout": False}
    @router.post("/reserve")
    def reserve_plan(body: ReserveRequest):
        # All remnants are reserved in one transaction or none is. Each layout is
        # re-checked by the competition checker before it is stored.
        pattern = body.instance.model_dump(mode="json", exclude_none=True)
        ids = [a.remnant_id for a in body.allocations]
        if len(set(ids)) != len(ids):
            raise HTTPException(422, "Một mảnh xuất hiện hai lần trong kế hoạch.")
        with closing(connect()) as con:
            con.execute("BEGIN IMMEDIATE")
            rows = {r["id"]: r for r in con.execute(
                f"SELECT * FROM remnants WHERE id IN ({','.join('?' * len(ids))})", ids)}
            missing = [i for i in ids if i not in rows]
            if missing:
                raise HTTPException(404, "Không tìm thấy mảnh vải: " + ", ".join(missing))
            busy = [rows[i]["name"] for i in ids if rows[i]["status"] != "available"]
            if busy:
                raise HTTPException(409, "Mảnh không còn trong kho: " + ", ".join(busy) + ". Chưa giữ chỗ mảnh nào.")
            for a in body.allocations:
                r = rows[a.remnant_id]
                report = validate({**pattern, "L": r["length"], "W": r["width"]}, a.placements)
                if not report["valid"] or report["n"] < a.products:
                    raise HTTPException(422, f"Sơ đồ cho {r['name']} không qua checker. Chưa giữ chỗ mảnh nào.")
            for a in body.allocations:
                layout = json.dumps({"pieces": pattern["pieces"], "placements": a.placements})
                con.execute("UPDATE remnants SET status='reserved', layout=? WHERE id=?", (layout, a.remnant_id))
            con.commit()
        return [read_remnant(i) for i in ids]
    @router.post("/{remnant_id}/offcuts", status_code=201)
    def record_offcut(remnant_id: str, body: Offcut):
        # The measured leftover after cutting becomes a child record; the parent
        # is marked used. With a stored layout the leftover must sit in a free
        # corner; without one only its size can be checked.
        with closing(connect()) as con:
            con.execute("BEGIN IMMEDIATE")
            parent = con.execute("SELECT * FROM remnants WHERE id=?", (remnant_id,)).fetchone()
            if parent is None:
                raise HTTPException(404, "Không tìm thấy mảnh vải")
            fits = (body.length <= parent["length"] and body.width <= parent["width"]) or \
                   (body.length <= parent["width"] and body.width <= parent["length"])
            if not fits:
                raise HTTPException(422, "Phần dư không thể lớn hơn mảnh gốc.")
            check = "size"
            if parent["layout"]:
                layout = json.loads(parent["layout"])
                used = _placed_region(layout, layout["placements"])
                if not _offcut_fits_free_corner(body.length, body.width, parent["length"], parent["width"], used):
                    raise HTTPException(422, "Phần dư chồng lên vùng đã xếp rập (xét ở 4 góc mảnh gốc).")
                check = "layout"
            record = {"id": uuid.uuid4().hex, "name": (parent["name"] + " · phần dư")[:100],
                      "material": parent["material"], "color": parent["color"],
                      "location": body.location or parent["location"], "length": body.length,
                      "width": body.width, "source": ("Phần dư từ " + parent["name"])[:200],
                      "status": "available", "parent_id": parent["id"]}
            insert(con, record)
            con.execute("UPDATE remnants SET status='used' WHERE id=?", (remnant_id,))
            con.commit()
        return {**record, "has_layout": False, "check": check}
    @router.patch("/{remnant_id}")
    def change_remnant(remnant_id: str,body: Change):
        with closing(connect()) as con:
            con.execute("BEGIN IMMEDIATE")
            row=con.execute("SELECT status FROM remnants WHERE id=?", (remnant_id,)).fetchone()
            if row is None:
                raise HTTPException(404,"Không tìm thấy mảnh vải")
            if row["status"]=="used" and body.status!="used":
                raise HTTPException(409,"Mảnh đã sử dụng")
            if body.status == "available":  # releasing a reservation drops its layout
                con.execute("UPDATE remnants SET status=?, layout=NULL WHERE id=?",(body.status,remnant_id))
            else:
                con.execute("UPDATE remnants SET status=? WHERE id=?",(body.status,remnant_id))
            con.commit()
        return read_remnant(remnant_id)
    return router
