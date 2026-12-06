# Backend Integration Guide (`Cognify` Frontend → Custom Backend)

The frontend is decoupled from data transport via `src/services/interfaces.ts` and `src/services/serviceRegistry.ts`.

## Switching from Mock Adapters to Your Live Backend

1. Copy `.env.example` to `.env.local`.
2. Set:
   ```env
   VITE_API_BASE_URL=https://your-backend-host/api/v1
   VITE_WS_BASE_URL=wss://your-backend-host/ws
   VITE_USE_MOCK_API=false
   VITE_ENABLE_DEMO_MODE=false
   ```
3. Restart `npm run dev` or rebuild `npm run build`.
4. All calls in `src/services/live/liveApiAdapters.ts` automatically route through `src/services/apiClient.ts` with `Authorization: Bearer <token>`.

## Expected REST Endpoints

| Service | Method & Path | Request Payload | Response Shape |
|---|---|---|---|
| **Auth** | `GET /auth/session` | — | `{ token, userId, isDemo } \| null` |
| **Auth** | `POST /auth/login` | `{ email, password }` | `{ token, userId, isDemo }` |
| **Auth** | `POST /auth/logout` | — | `204 No Content` |
| **Profile** | `GET /students/me` | — | `StudentProfile` |
| **Profile** | `PATCH /students/me` | `Partial<StudentProfile>` | `StudentProfile` |
| **Tutor** | `GET /tutor/conversations` | — | `TutorConversation[]` |
| **Tutor** | `POST /tutor/conversations/:id/turns` | `TutorTurnInput` | `{ studentEntry, tutorReply, updatedConversation }` |
| **Tutor** | `POST /tutor/conversations/:id/messages/:msgId/report` | `{ reason }` | `200 OK` |
| **Slip Mode** | `GET /slips` | — | `UploadedSlip[]` |
| **Slip Mode** | `POST /slips/upload` | `SlipUploadInput` | `UploadedSlip` |
| **Slip Mode** | `POST /slips/:slipId/questions/:qId/attempt` | `{ attempt, language }` | `{ question, feedback, hint?, misconception? }` |
| **Slip Mode** | `POST /slips/:slipId/questions/:qId/viva/:vivaId` | `{ answer }` | `{ feedback, passed }` |
| **Slip Mode** | `POST /slips/:slipId/questions/:qId/transfer` | `{ answer }` | `{ passed, feedback }` |
| **Code Autopsy** | `GET /autopsy/problems` | — | `CodingProblem[]` |
| **Code Autopsy** | `POST /autopsy/analyze` | `{ problemId, language, code, customProblemStatement? }` | `CodeAutopsyReport` |
| **Knowledge** | `GET /curriculum/subjects?university=:uid` | — | `UniversitySyllabusSubject[]` |
| **Knowledge** | `GET /knowledge/graph` | — | `ConceptNode[]` |
| **Knowledge** | `GET /knowledge/misconceptions` | — | `MisconceptionRecord[]` |
| **Arena** | `GET /assessments/arena` | — | `ArenaChallenge[]` |
| **Revision** | `GET /revision/queue` | — | `RevisionItem[]` |

## Security & Educational Safety Notes

- **Never put LLM API keys in `.env.local` under `VITE_*`**. All LLM calls, RAG over university syllabi, OCR extraction, and native C/C++/Python/Java code execution must happen on the backend.
- `CodeAutopsyReport.verificationStatus` distinguishes `verified_execution` (actual sandbox test execution), `verified_symbolic` (structured mathematical/invariant verification), and `unverified_guidance` (static/LLM guidance). Preserve these flags in backend responses so the UI never presents unverified LLM claims as proven execution.
