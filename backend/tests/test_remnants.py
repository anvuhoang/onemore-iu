from fastapi.testclient import TestClient
from app.main import create_app

def test_remnant_inventory_persists_and_used_is_terminal(tmp_path):
    client = TestClient(create_app(tmp_path))
    body = dict(name='Denim A',material='Denim',color='Blue',location='A1',length=170,width=110,source='job1')
    assert client.post('/api/v1/remnants',json={**body,'length':0}).status_code == 422
    row = client.post('/api/v1/remnants',json=body).json()
    path='/api/v1/remnants/'+row['id']
    assert row['status']=='available'
    assert client.patch(path,json={'status':'reserved'}).json()['status']=='reserved'
    restarted=TestClient(create_app(tmp_path))
    assert restarted.get(path).json()['status']=='reserved'
    assert restarted.patch(path,json={'status':'used'}).json()['status']=='used'
    assert restarted.patch(path,json={'status':'available'}).status_code==409
    assert restarted.get('/api/v1/remnants/unknown').status_code==404


def test_search_matches_only_available_and_returns_complete_valid_layouts(tmp_path):
    from solver.checker import validate
    client = TestClient(create_app(tmp_path))
    body = dict(name="A", material="Denim", color="Blue", location="A1",
                length=170, width=110, source="")
    good = client.post("/api/v1/remnants", json=body).json()
    small = client.post("/api/v1/remnants", json={**body, "name": "Small", "length": 20}).json()
    other = client.post("/api/v1/remnants", json={**body, "name": "Other", "material": "Cotton"}).json()
    client.patch("/api/v1/remnants/" + other["id"], json={"status": "reserved"})
    instance = {"L": 6000, "W": 1500, "pieces": [
        {"id": "panel", "quantity": 2, "vertices": [[0,0],[80,0],[80,105],[0,105]]}
    ]}
    response = client.post("/api/v1/remnants/search", json={
        "instance": instance, "requested": 3, "material": "denim", "color": "blue"
    })
    assert response.status_code == 200
    data = response.json()
    assert data["searched"] == 2
    assert [r["remnant"]["id"] for r in data["results"]] == [good["id"]]
    row = data["results"][0]
    assert row["products"] == 1
    assert validate({**instance, "L":170, "W":110}, row["placements"])["valid"]
    assert client.post("/api/v1/remnants/search", json={"instance":instance,"requested":0}).status_code == 422
    assert data["plan"] == {"allocations": [{"remnant_id": good["id"], "products": 1}],
                            "products": 1, "shortfall": 2, "area": 18700}


def test_record_offcut_creates_linked_child_and_marks_parent_used(tmp_path):
    client = TestClient(create_app(tmp_path))
    parent = client.post("/api/v1/remnants", json=dict(
        name="Denim A", material="Denim", color="Blue", location="A1",
        length=500, width=300, source="job1")).json()
    url = "/api/v1/remnants/" + parent["id"] + "/offcuts"
    assert client.post(url, json={"length": 600, "width": 100}).status_code == 422
    assert client.post("/api/v1/remnants/missing/offcuts", json={"length": 10, "width": 10}).status_code == 404
    child = client.post(url, json={"length": 200, "width": 120, "location": "B2"})
    assert child.status_code == 201
    child = child.json()
    assert child["parent_id"] == parent["id"] and child["status"] == "available"
    assert (child["material"], child["color"], child["location"]) == ("Denim", "Blue", "B2")
    assert child["name"] == "Denim A · phần dư"
    assert client.get("/api/v1/remnants/" + parent["id"]).json()["status"] == "used"
    assert client.get("/api/v1/remnants/" + parent["id"]).json()["parent_id"] is None
    # Hồ sơ đã dùng vẫn ghi được thêm phần dư thứ hai; dữ liệu còn sau khi khởi động lại.
    assert client.post(url, json={"length": 100, "width": 100}).status_code == 201
    rows = TestClient(create_app(tmp_path)).get("/api/v1/remnants").json()
    assert sum(r["parent_id"] == parent["id"] for r in rows) == 2


def test_old_database_without_parent_column_is_migrated(tmp_path):
    import sqlite3
    con = sqlite3.connect(tmp_path / "remnants.sqlite3")
    con.execute("""CREATE TABLE remnants (id TEXT PRIMARY KEY, name TEXT, material TEXT, color TEXT,
        location TEXT, length INTEGER, width INTEGER, source TEXT, status TEXT)""")
    con.execute("INSERT INTO remnants VALUES ('old','Old','Denim','','',100,100,'','available')")
    con.commit(); con.close()
    client = TestClient(create_app(tmp_path))
    assert client.get("/api/v1/remnants/old").json()["parent_id"] is None


def test_plan_minimises_total_area_where_greedy_would_not():
    from app.remnants import plan_allocation
    # Tham lam lấy a (3) rồi b: 1100 mm². Tối ưu là b + c: 400 mm².
    plan = plan_allocation([_match("a", 3, 900, 1), _match("b", 2, 200, 1), _match("c", 2, 200, 1)], 4)
    assert sorted(a["remnant_id"] for a in plan["allocations"]) == ["b", "c"]
    assert plan["area"] == 400 and plan["shortfall"] == 0


PANEL = {"L": 6000, "W": 1500, "pieces": [
    {"id": "panel", "quantity": 2, "vertices": [[0,0],[80,0],[80,105],[0,105]]}]}


def _search(client, requested=1):
    return client.post("/api/v1/remnants/search", json={"instance": PANEL, "requested": requested}).json()


def _reserve_body(data):
    rows = {r["remnant"]["id"]: r for r in data["results"]}
    return {"instance": PANEL, "allocations": [
        {"remnant_id": a["remnant_id"], "products": a["products"],
         "placements": [p for p in rows[a["remnant_id"]]["placements"] if p["set_id"] <= a["products"]]}
        for a in data["plan"]["allocations"]]}


def _new(client, name, length=170, width=110):
    return client.post("/api/v1/remnants", json=dict(
        name=name, material="Denim", color="Blue", location="A1",
        length=length, width=width, source="")).json()


def test_reserve_is_all_or_nothing_and_stores_checked_layout(tmp_path):
    client = TestClient(create_app(tmp_path))
    one, two = _new(client, "One"), _new(client, "Two")
    body = _reserve_body(_search(client, 2))
    assert len(body["allocations"]) == 2
    client.patch("/api/v1/remnants/" + two["id"], json={"status": "reserved"})
    clash = client.post("/api/v1/remnants/reserve", json=body)
    assert clash.status_code == 409
    assert client.get("/api/v1/remnants/" + one["id"]).json()["status"] == "available"
    client.patch("/api/v1/remnants/" + two["id"], json={"status": "available"})
    # Sơ đồ giả (chồng mảnh) bị checker từ chối, không giữ chỗ gì.
    fake = {**body, "allocations": [{**body["allocations"][0], "placements":
            body["allocations"][0]["placements"][:1] * 2}]}
    assert client.post("/api/v1/remnants/reserve", json=fake).status_code == 422
    assert client.get("/api/v1/remnants/" + one["id"]).json()["status"] == "available"
    ok = client.post("/api/v1/remnants/reserve", json=body)
    assert ok.status_code == 200
    assert {r["status"] for r in ok.json()} == {"reserved"}
    row = client.get("/api/v1/remnants/" + one["id"]).json()
    assert row["has_layout"] is True and "layout" not in row
    client.patch("/api/v1/remnants/" + one["id"], json={"status": "available"})
    assert client.get("/api/v1/remnants/" + one["id"]).json()["has_layout"] is False


def test_offcut_is_checked_against_stored_layout(tmp_path):
    client = TestClient(create_app(tmp_path))
    parent = _new(client, "Wide", length=300, width=110)
    data = _search(client, 1)
    assert client.post("/api/v1/remnants/reserve", json=_reserve_body(data)).status_code == 200
    used = max(max(v[0] for v in p["vertices"]) for p in data["results"][0]["placements"])
    free = int(300 - used) - 2
    url = "/api/v1/remnants/" + parent["id"] + "/offcuts"
    # Cả tấm 300 x 110 chồng lên vùng đã cắt: bị từ chối dù không lớn hơn mảnh gốc.
    bad = client.post(url, json={"length": 290, "width": 110})
    assert bad.status_code == 422 and "chồng" in bad.json()["detail"]
    good = client.post(url, json={"length": free, "width": 110})
    assert good.status_code == 201 and good.json()["check"] == "layout"


def test_offcut_without_layout_reports_size_only_check(tmp_path):
    client = TestClient(create_app(tmp_path))
    parent = _new(client, "Loose", length=300, width=110)
    r = client.post("/api/v1/remnants/" + parent["id"] + "/offcuts", json={"length": 100, "width": 100})
    assert r.status_code == 201 and r.json()["check"] == "size"


def _match(rid, products, length, width=100):
    return {"remnant": {"id": rid, "length": length, "width": width}, "products": products}


def test_plan_prefers_smallest_single_piece_that_covers_rest():
    from app.remnants import plan_allocation
    plan = plan_allocation([_match("big", 5, 500), _match("mid", 3, 300), _match("small", 2, 200)], 2)
    assert plan == {"allocations": [{"remnant_id": "small", "products": 2}], "products": 2, "shortfall": 0,
                    "area": 20000}


def test_plan_combines_pieces_without_reusing_one():
    from app.remnants import plan_allocation
    plan = plan_allocation([_match("a", 3, 300), _match("b", 2, 200), _match("c", 1, 100)], 4)
    # a (3) không đủ một mình; còn 1 -> chọn mảnh nhỏ nhất đủ 1 là c.
    assert plan["allocations"] == [{"remnant_id": "a", "products": 3}, {"remnant_id": "c", "products": 1}]
    assert plan["products"] == 4 and plan["shortfall"] == 0
    short = plan_allocation([_match("a", 3, 300), _match("b", 2, 200)], 9)
    assert [a["remnant_id"] for a in short["allocations"]] == ["a", "b"]
    assert short["products"] == 5 and short["shortfall"] == 4
    assert plan_allocation([], 3) == {"allocations": [], "products": 0, "shortfall": 3, "area": 0}


def test_search_plan_across_two_remnants_is_geometrically_valid(tmp_path):
    from solver.checker import validate
    client = TestClient(create_app(tmp_path))
    base = dict(material="Denim", color="Blue", location="A1", source="", width=110)
    one = client.post("/api/v1/remnants", json={**base, "name": "One", "length": 170}).json()
    two = client.post("/api/v1/remnants", json={**base, "name": "Two", "length": 170}).json()
    instance = {"L": 6000, "W": 1500, "pieces": [
        {"id": "panel", "quantity": 2, "vertices": [[0,0],[80,0],[80,105],[0,105]]}
    ]}
    data = client.post("/api/v1/remnants/search", json={"instance": instance, "requested": 2}).json()
    plan = data["plan"]
    assert plan["products"] == 2 and plan["shortfall"] == 0
    assert sorted(a["remnant_id"] for a in plan["allocations"]) == sorted([one["id"], two["id"]])
    by_id = {r["remnant"]["id"]: r for r in data["results"]}
    for a in plan["allocations"]:
        rows = [p for p in by_id[a["remnant_id"]]["placements"] if p["set_id"] <= a["products"]]
        report = validate({**instance, "L": 170, "W": 110}, rows)
        assert report["valid"] and report["n"] == a["products"]
