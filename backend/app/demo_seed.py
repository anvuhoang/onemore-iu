"""Sample fabric inventory for public demos (enabled with SEED_DEMO=1).

Goes through the real API so every reserved layout is searched and re-checked
exactly as a user action would be. Runs only when the inventory is empty.
"""
import httpx

SOURCE = "Dữ liệu mẫu demo"
ROWS = [
    ("Denim xanh đậm A1", "Denim", "Xanh đậm", "Kệ A1", 420, 300),
    ("Denim xanh đậm A2", "Denim", "Xanh đậm", "Kệ A1", 170, 110),
    ("Denim xanh đậm A3", "Denim", "Xanh đậm", "Kệ A2", 175, 115),
    ("Denim wash nhạt", "Denim", "Xanh nhạt", "Kệ A2", 600, 250),
    ("Kaki be B1", "Kaki", "Be", "Kệ B1", 500, 400),
    ("Kaki be B2", "Kaki", "Be", "Kệ B1", 260, 180),
    ("Kaki đen B3", "Kaki", "Đen", "Kệ B2", 900, 350),
    ("Canvas trắng C1", "Canvas", "Trắng", "Kệ C1", 1200, 600),
    ("Canvas trắng C2", "Canvas", "Trắng", "Kệ C1", 300, 220),
    ("Cotton kẻ sọc D1", "Cotton", "Kẻ sọc", "Kệ D1", 380, 260),
    ("Linen xám E1", "Linen", "Xám", "Kệ E1", 450, 330),
    ("Denim vụn nhỏ", "Denim", "Xanh đậm", "Thùng vụn", 60, 40),
]
CARD_HOLDER = {"L": 6000, "W": 1500, "pieces": [
    {"id": "panel", "quantity": 2, "vertices": [[0, 0], [80, 0], [80, 105], [0, 105]]}]}


async def seed_demo(app) -> bool:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://seed/api/v1") as api:
        async def call(method, path, body=None):
            r = await api.request(method, path, json=body)
            r.raise_for_status()
            return r.json()

        if await call("GET", "/remnants"):
            return False
        ids = {}
        for name, material, color, location, length, width in ROWS:
            row = await call("POST", "/remnants", dict(name=name, material=material, color=color,
                                                        location=location, length=length, width=width,
                                                        source=SOURCE))
            ids[name] = row["id"]
        # A real plan for two card holders on dark denim, reserved with checked layouts.
        found = await call("POST", "/remnants/search", {"instance": CARD_HOLDER, "requested": 2,
                                                         "material": "denim", "color": "xanh đậm"})
        by_id = {r["remnant"]["id"]: r for r in found["results"]}
        allocations = [{"remnant_id": a["remnant_id"], "products": a["products"],
                        "placements": [p for p in by_id[a["remnant_id"]]["placements"]
                                       if p["set_id"] <= a["products"]]}
                       for a in found["plan"]["allocations"]]
        if allocations:
            await call("POST", "/remnants/reserve", {"instance": CARD_HOLDER, "allocations": allocations})
        # Lineage example and a used piece.
        await call("POST", f"/remnants/{ids['Kaki be B1']}/offcuts",
                   {"length": 500, "width": 120, "location": "Kệ B1"})
        await call("PATCH", f"/remnants/{ids['Canvas trắng C2']}", {"status": "used"})
        return True
