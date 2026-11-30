# Meridian CMS

Industry-neutral multi-website CMS. Interior design is the first demo site, not the product.

Architecture, schema, isolation, and the development roadmap are in [CMS_PLATFORM.md](CMS_PLATFORM.md).

## Run locally

```bash
docker compose up -d
copy .env.example .env.local
npm install
npm run db:setup
npm run dev
```

- Public demo: http://localhost:3000
- Admin: http://localhost:3000/admin/login
- Database: Postgres 16 on port 5433, or a Neon connection string in `DATABASE_URL`

Change `ADMIN_PASSWORD` and `EDITOR_PASSWORD` before sharing the deployment. The editor account can open Modura Atelier and cannot read Harbor & Co.
