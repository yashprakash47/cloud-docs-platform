# CloudDocs Platform

[![Java 21](https://img.shields.io/badge/Java-21-18181B?style=for-the-badge&logo=openjdk&logoColor=white)](https://www.oracle.com/java/)
[![Spring Boot 3.5.5](https://img.shields.io/badge/Spring_Boot-3.5.5-18181B?style=for-the-badge&logo=spring-boot&logoColor=white)](https://spring.io/projects/spring-boot)
[![React 18](https://img.shields.io/badge/React-18-18181B?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![AWS](https://img.shields.io/badge/AWS-Cloud-18181B?style=for-the-badge&logo=amazon-aws&logoColor=white)](https://aws.amazon.com/)
[![CI](https://img.shields.io/github/actions/workflow/status/yashprakash47/cloud-docs-platform/ci.yml?branch=main&label=CI&style=for-the-badge)](https://github.com/yashprakash47/cloud-docs-platform/actions)

> **Live App**: [http://65.0.151.57:8080/](http://65.0.151.57:8080/)  
> **Health Check**: [http://65.0.151.57:8080/actuator/health](http://65.0.151.57:8080/actuator/health)

CloudDocs is a multi-tenant enterprise document management and intelligence platform built with a Spring Boot 3.5.5 modular monolith, an embedded React + TypeScript SPA styled in a **Graphite Monochrome** dark/light design system, and AWS cloud infrastructure (S3, SQS, Lambda, RDS PostgreSQL 18, EC2, Docker).

---

## Architecture

```mermaid
flowchart LR
    Client["React 18 + Vite SPA (Browser)"]
    API["Spring Boot 3.5.5 (EC2 / Docker :8080)"]
    S3["Amazon S3 Bucket (CORS Presigned Storage)"]
    Lambda["AWS Lambda (ObjectCreated Router)"]
    SQS["Amazon SQS (Processing Queue)"]
    Worker["PDFBox 3.0.4 & Text Extraction Worker"]
    RDS["Amazon RDS PostgreSQL 18"]

    Client -->|"JWT / OIDC, Metadata, Share Links"| API
    Client -->|"1. Presigned PUT / GET (Direct S3)"| S3
    S3 -->|"2. S3 Event"| Lambda
    Lambda -->|"3. Enqueue Job"| SQS
    SQS -->|"4. Long-Poll Consumer"| Worker
    Worker -->|"5. Extract Text, Tags & Summary"| S3
    Worker -->|"6. Save Intelligence & Status"| RDS
    API <-->|"JDBC + Flyway (V1-V8)"| RDS
```

---

## Key Features

- **JWT & Google OIDC Authentication**: Stateless signed JWT email/password sign-up and sign-in alongside optional Google OpenID Connect single sign-on.
- **Multi-Tenant Isolation & RBAC**: Tenant-scoped workspaces with member management and role-based access control (`ADMIN`, `COLLABORATOR`, `VIEWER`).
- **Direct S3 Presigned Transfers**: Browser uploads (`PUT`) and downloads (`GET`) go directly to Amazon S3 via presigned URLs with bucket CORS enabled, plus real-time `XMLHttpRequest` progress tracking and backend fallback support.
- **Expiring Public Share Links**: Passwordless tokenized `/share/<token>` routes with configurable expiration windows and view-only vs. download permissions.
- **Document Intelligence & Full-Text Search**: Event-driven AWS Lambda + SQS worker extracts text from uploaded PDFs via Apache PDFBox 3.0.4 (and plain text), generates summaries and tag suggestions, and powers tenant-scoped full-text search.
- **Lifecycle Management & 30-Day Trash Retention**: Folder hierarchy, Active / Draft / Archived states, soft delete to Recently Deleted with countdown retention badges, restore, and permanent purge after 30 days.
- **Graphite Monochrome UI & Motion**: Single-host embedded SPA with accessible WCAG AA dark/light themes, Inter + JetBrains Mono typography, Lucide iconography, Framer Motion transitions, drag-and-drop overlay, shimmer skeletons, and in-app toasts/confirmations.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Backend** | Java 21 (Temurin), Spring Boot 3.5.5, Spring Web, Spring JDBC, Actuator |
| **Persistence** | Amazon RDS PostgreSQL 18 (prod), H2 in-memory (local), Flyway (`V1`–`V8`) |
| **Document Parsing** | Apache PDFBox 3.0.4 |
| **Frontend** | React 18, TypeScript, Vite 8, Framer Motion, Lucide React, Inter & JetBrains Mono |
| **Cloud & Runtime** | AWS S3, AWS Lambda, Amazon SQS, Amazon EC2, Amazon ECR, Docker |
| **CI/CD** | GitHub Actions |

---

## Local Development

### Prerequisites
- **Java 21** (Eclipse Temurin)
- **Node.js 20+** and **npm**
- **Docker Engine** (optional, for Postgres container stack)

### Option 1: Docker Compose (PostgreSQL + Backend)

```powershell
docker compose up --build
```

- App URL: `http://localhost:8080/`
- Health: `http://localhost:8080/actuator/health`

### Option 2: Standalone Backend & Frontend Dev Server

```powershell
# 1. Start Spring Boot backend (defaults to H2 + local storage)
cd backend
.\mvnw.cmd spring-boot:run

# 2. Start Vite dev server with hot reload (separate terminal)
cd frontend
npm install
npm run dev
```

- Vite dev server runs at `http://localhost:5173/` with `/api` and `/actuator` proxied to `:8080`.

### Build & Verify

```powershell
# Frontend typecheck and production bundle
npm --prefix frontend run typecheck
npm --prefix frontend run build

# Backend tests & executable JAR
cd backend
.\mvnw.cmd clean test
```

---

## License

MIT License
