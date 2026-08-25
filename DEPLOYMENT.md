# Production Deployment Checklist

This checklist covers deploying the RAG Document Chat app to Vercel (or any Node.js host) after completing Checkpoint 17.

## Environment Variables

Configure the following in your Vercel project settings:

| Variable | Required | Purpose |
|----------|----------|---------|
| `OPENAI_API_KEY` | Yes | OpenAI API key for embeddings and chat completions. |
| `MONGODB_URI` | Yes | MongoDB connection string. |
| `PINECONE_API_KEY` | Yes | Pinecone API key. |
| `PINECONE_INDEX_NAME` | Yes | Name of the Pinecone serverless index. |
| `BLOB_READ_WRITE_TOKEN` | No | Vercel Blob token for persistent original-file storage. If omitted, files are stored locally and may be lost between deploys. |
| `ENABLE_PRODUCTION_LOGS` | No | Set to `"true"` to surface `warn`/`info` logs in production. Errors are always logged. |

## Infrastructure Requirements

- **MongoDB**: A reachable MongoDB cluster (e.g., MongoDB Atlas).
- **Pinecone**: A serverless index matching `PINECONE_INDEX_NAME` with 1536 dimensions and cosine similarity.
- **Vercel Blob** (recommended for production): Store uploaded original files durably.

## Build Verification

Run a production build locally before deploying:

```bash
npm run build
```

Resolve any TypeScript or lint errors before pushing.

## Runtime Configuration

Long-running routes define `maxDuration`:

- `/api/chat` — 60s
- `/api/knowledge-chat` — 60s
- `/api/documents/upload` — 60s
- `/api/documents/[id]/reprocess` — 60s
- Other API routes — 30s

On Vercel Hobby, the maximum `maxDuration` for `nodejs` runtime is 60 seconds. Upgrade to Pro for longer-running functions.

## Upload & Request Limits

- Maximum upload size is **10 MB** per file (`app/api/documents/upload/route.ts`).
- Allowed file types: PDF, DOCX, TXT, Markdown.
- Chat request bodies must be JSON and are expected to be small; no additional body-size override is required.

## Production-Safe Defaults

- `console.error` calls are preserved so failures appear in Vercel Runtime Logs.
- `console.warn`, `console.info`, and `console.debug` are suppressed in production unless `ENABLE_PRODUCTION_LOGS=true`.
- The `X-Powered-By` header is disabled in `next.config.ts`.

## Before Deploying

- [ ] All required environment variables are set in Vercel.
- [ ] Pinecone index exists with dimension `1536` and metric `cosine`.
- [ ] MongoDB cluster allows connections from Vercel IPs.
- [ ] `npm run build` passes locally with no errors.
- [ ] `next lint` passes (or warnings are acceptable).
- [ ] Test upload, chat, and document deletion on the preview deployment.
- [ ] Verify `BLOB_READ_WRITE_TOKEN` is set if you need durable original-file storage.
