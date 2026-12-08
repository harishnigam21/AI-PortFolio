# Portfolio development

Use Node.js 22.12 or newer. Run each service from its own directory.

## Backend

In `backend`, copy `.env.example` to `.env` if you need a new configuration. Set `MONGO_URL` and `DB_NAME` for portfolio storage, chat logs, and visitor tracking. Set `OPENROUTER_API_KEY` for chat and `FRONTEND_HOST` to the frontend origin. Keep the existing database name to retain the `chat_logs` and `viewers` collections.

```sh
npm ci
npm run dev
```

The API listens on port 8000 by default. It serves `GET /`, `GET /api/portfolio`, `POST /api/chat`, and `POST /new_user`. On the first portfolio request, the backend initializes the `portfolio` collection with the `main` document using `backend/src/portfolio-data.ts`. The API serves the document's `data` field. Existing documents take precedence over the seed.

## Frontend

In `frontend`, copy `.env.example` to `.env.local` if you need a new configuration. Set `NEXT_PUBLIC_BACKEND_HOST` to the backend URL before building. An optional server-side `GITHUB_TOKEN` authenticates GitHub README requests for repositories listed in the portfolio.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. In either directory, run `npm run build` followed by `npm start` for production.

Next.js fetches the portfolio from the backend on each page request. Set the optional server-only `BACKEND_HOST` if the Next.js server reaches the backend at a different URL from the browser. Start the backend before opening the portfolio.

The resume preview, PDF, and chat profile use the same portfolio document as the homepage. Edit the portfolio profile, contact links, experience, education, skills, certificates, or featured projects to update future resumes. The resume includes each featured project's title, short description, a brief excerpt from its details, tech stack, and links. Existing documents migrate the old resume fields into the portfolio on their first read.
