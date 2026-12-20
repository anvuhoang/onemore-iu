from fastapi.testclient import TestClient
from app.main import create_app


def test_static_web_and_spa_fallback(tmp_path, monkeypatch):
    web = tmp_path / "web"
    (web / "assets").mkdir(parents=True)
    (web / "index.html").write_text("<html>app</html>", encoding="utf-8")
    (web / "assets" / "a.js").write_text("js", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("no", encoding="utf-8")
    monkeypatch.setenv("STATIC_DIR", str(web))
    client = TestClient(create_app(tmp_path / "data"))
    assert client.get("/").text == "<html>app</html>"
    assert client.get("/assets/a.js").text == "js"
    assert client.get("/kho-vai").text == "<html>app</html>"  # SPA route
    assert client.get("/../secret.txt").text != "no"
    assert client.get("/assets/..%2F..%2Fsecret.txt").text != "no"
    assert client.get("/api/v1/health").json()["status"] == "ok"
    assert client.get("/api/v1/unknown").status_code == 404


def test_without_static_dir_only_api(tmp_path, monkeypatch):
    monkeypatch.delenv("STATIC_DIR", raising=False)
    client = TestClient(create_app(tmp_path))
    assert client.get("/").status_code == 404


def test_seed_demo_fills_empty_inventory_once(tmp_path, monkeypatch):
    monkeypatch.setenv("SEED_DEMO", "1")
    with TestClient(create_app(tmp_path)) as client:
        rows = client.get("/api/v1/remnants").json()
    assert len(rows) == 13
    assert {r["status"] for r in rows if r["has_layout"]} == {"reserved"}
    assert sum(r["has_layout"] for r in rows) == 2
    assert sum(r["parent_id"] is not None for r in rows) == 1
    with TestClient(create_app(tmp_path)) as again:  # restart: not seeded twice
        assert len(again.get("/api/v1/remnants").json()) == 13
