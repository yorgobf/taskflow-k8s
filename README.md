# TaskFlow – Task Manager

A task manager web app built for AIDE 501 DevOps – Assignment 1.

- **Frontend:** React (Vite) + React Router – 3 pages: Home, Tasks, Stats
- **Backend:** Node.js + Express REST API
- **Database:** PostgreSQL

## Run locally (Step 1)

You need 3 terminals.

**1. Database** (PostgreSQL in Docker, port 5432):
```bash
docker run -d --name taskflow-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=taskdb -p 5432:5432 postgres:16-alpine
```

**2. Backend** (http://localhost:4000):
```bash
cd backend
npm install
npm start
```

**3. Frontend** (http://localhost:3000):
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 in your browser.

## Run with Docker (Step 2)

The app runs as 3 containers managed by `docker-compose.yml`:

| Service    | Image                  | Role                                          |
|------------|------------------------|-----------------------------------------------|
| `frontend` | `taskflow-frontend:1.0`| Nginx serving React, forwards `/api` to backend |
| `backend`  | `taskflow-backend:1.0` | Express REST API on port 4000 (internal)       |
| `db`       | `postgres:16-alpine`   | PostgreSQL, data stored in `db-data` volume    |

```bash
docker compose up -d --build     # build images and start everything
docker compose ps                # check status
docker compose logs -f backend   # view logs
docker compose down              # stop (data is kept in the volume)
docker compose down -v           # stop AND delete the database data
```

Open http://localhost in your browser.

### Build and run a single image manually

```bash
docker build -t taskflow-frontend:1.0 ./frontend
docker run -d --name web-test -p 8080:80 taskflow-frontend:1.0
# open http://localhost:8080 (pages load; API needs the full compose stack)
docker rm -f web-test
```

## API endpoints

| Method | Endpoint             | Description                                   |
|--------|----------------------|-----------------------------------------------|
| GET    | `/api/health`        | API + database health check                   |
| GET    | `/api/tasks`         | List tasks (`?status=pending` / `completed`)  |
| GET    | `/api/tasks/:id`     | Get one task                                  |
| POST   | `/api/tasks`         | Create a task `{title, description, priority}`|
| PATCH  | `/api/tasks/:id`     | Update a task (e.g. `{completed: true}`)      |
| DELETE | `/api/tasks/:id`     | Delete a task                                 |
| GET    | `/api/stats`         | Task statistics                               |
