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
