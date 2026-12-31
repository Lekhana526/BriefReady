# BriefReady frontend (Chinnamalreddy Lekhana)
React + Tailwind. Run: `npm install && npm run dev`

## Variable
`VITE_API_URL`: backend address, no trailing slash. Copy `.env.example` to `.env`.
Empty means demo mode (sample request only, no AI).

## API contract with the backend
`POST /analyze` `{request}` returns
`{title, items:[{id,type,status,text,quote,start,end,flag}], questions:[{id,itemId,text,options}]}`
- status: confirmed | unclear | missing. Offsets count characters as Python does.
- type: deliverable | feature | constraint | date | responsibility | decision
- questions are in priority order; reply numbers mean position in the `questions` array sent to `/reply`.

`POST /reply` `{request, items, questions, reply}` returns `{updates:[{itemId,value,conflict}]}`

The backend must allow this site's origin in CORS.

## Deploy (Vercel)
Import the repo, set Root Directory to `frontend`, add `VITE_API_URL`, deploy.

## AI assistance
The frontend code was generated with significant help from an AI assistant (Claude).
