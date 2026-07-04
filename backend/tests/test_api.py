import pytest
from httpx import AsyncClient
from backend.app.main import app, create_db_and_tables

@pytest.fixture(scope="module")
def anyio_backend():
    return 'asyncio'

@pytest.fixture(scope="module")
async def client():
    create_db_and_tables()
    async with AsyncClient(app=app, base_url="http://test") as ac:
        yield ac

@pytest.mark.anyio
async def test_register_and_login(client: AsyncClient):
    # register
    resp = await client.post('/auth/register', json={'email': 'testuser@example.com', 'password': 'testpass'})
    assert resp.status_code == 200
    data = resp.json()
    assert data['email'] == 'testuser@example.com'

    # login
    resp = await client.post('/auth/token', data={'username': 'testuser@example.com', 'password': 'testpass'})
    assert resp.status_code == 200
    token = resp.json().get('access_token')
    assert token

    # access protected endpoint
    headers = {'Authorization': f'Bearer {token}'}
    resp = await client.get('/users/me', headers=headers)
    assert resp.status_code == 200
    assert resp.json()['email'] == 'testuser@example.com'
