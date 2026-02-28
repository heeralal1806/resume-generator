## AI-Powered ATS Resume Optimizer

This project is a full-stack web application similar to popular resume optimization tools. It:

- Accepts a user resume and job description
- Uses OpenAI to generate an ATS-optimized resume
- Provides ~10 visual templates the user can select
- Exports the resume as a PDF
- Calculates an ATS score and explains the reasoning
- Extracts skills, identifies gaps, and suggests a learning roadmap
- Generates AI mock interview questions tailored to the role

### Tech Stack

- **Front-end**: React (Vite), modern responsive UI
- **Back-end**: Node.js, Express
- **Database**: Neon (Postgres)
- **AI**: OpenAI API

### Project Structure

- `client/` – React front-end
- `server/` – Express back-end + Postgres (Neon)

### Getting Started

#### 1. Prerequisites

- Node.js (LTS)
- npm or yarn
- A Neon Postgres database
- An OpenAI API key

#### 2. Environment Variables

Create a `.env` file in `server/` (you can copy from `.env.example` once it exists) with:

```bash
OPENAI_API_KEY=your_openai_api_key_here
DATABASE_URL=your_neon_postgres_connection_string
PORT=5000
CLIENT_ORIGIN=http://localhost:5173
```

#### 3. Install Dependencies

From the project root:

```bash
cd server
npm install

cd ../client
npm install
```

#### 4. Run the App

In one terminal:

```bash
cd server
npm run dev
```

In another terminal:

```bash
cd client
npm run dev
```

Then open the printed URL from the client (typically `http://localhost:5173`).

### Notes

- This codebase is designed to be extended. You can refine prompts, add more templates, and improve the scoring logic over time.
- Make sure to keep your `.env` files out of version control.

