# Portfolio development

Use Node.js 22.12 or newer. Run each service from its own directory.

## Backend

In `backend`, copy `.env.example` to `.env` if you need a new configuration. Set `MONGO_URL`, `DB_NAME`, and `OPENROUTER_API_KEY` for chat and visitor tracking. Keep the existing MongoDB database name to continue using its `chat_logs` and `viewers` collections. Set `FRONTEND_HOST` to the frontend origin.

```sh
npm ci
npm run dev
```

The API listens on port 8000 by default. It serves `GET /`, `POST /api/chat`, and `POST /new_user`.

## Frontend

In `frontend`, copy `.env.example` to `.env.local` if you need a new configuration. Set `NEXT_PUBLIC_BACKEND_HOST` to the backend URL before building. An optional server-side `GITHUB_TOKEN` authenticates GitHub README requests for repositories listed in the portfolio.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. In either directory, run `npm run build` followed by `npm start` for production.
