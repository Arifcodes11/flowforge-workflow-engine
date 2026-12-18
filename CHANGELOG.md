# Changelog

All notable changes to FlowForge are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/); versions are
not tagged yet while the project is ongoing.

## [Unreleased]

### Changed
- Repository restructured to standard development layout: backend split into
  `controller/`, `dto/`, `entity/`, `repository/`, `exception/`, `filter/`
  packages; frontend components grouped by feature (`auth/`, `editor/`,
  `landing/`, `layout/`); `lib/api.ts` split into `lib/types.ts`,
  `lib/demo.ts`, and the HTTP client. No API or behavior changes.

### Added
- CI workflow (backend tests + frontend build), `.editorconfig`,
  `.gitattributes`, `CONTRIBUTING.md`, and `docs/` (architecture and
  development guides).

## 2026-12-18

### Added
- Initial public release of the FlowForge MVP: durable workflow engine
  (Java 21 + Spring Boot) with visual builder (Next.js + TypeScript),
  retries with backoff, persisted delays, condition branching, idempotent
  side effects, webhook triggers, and an email outbox. Status: ongoing.
