# Core service (ASP.NET Core)

Identity and groups: LDAP login, JWT, roles, CSV account import, class groups, student profiles.
Owner: Kiryl.

**Stack:** C#, .NET 10, ASP.NET Core (controllers), FluentValidation, Serilog, Swashbuckle, xUnit.

## Run in Docker

`docker compose up --build` from the repository root starts the whole stack with core. Swagger UI:
http://localhost:8080/api/core/swagger (through nginx). The [`Dockerfile`](Dockerfile) has two targets:

| Target | Compose service | What it is |
|---|---|---|
| `final` | `core` | The API on `aspnet:10.0-alpine`, non-root, health check on `/health/ready` |
| `migrate` | `core-migrate` | SDK image that runs `dotnet ef database update` once as `core_user` and exits |

After changing code, `docker compose up -d --build core` rebuilds both and applies new migrations.

## Run locally

Requires the [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0) and Docker.

1. Start a local PostgreSQL once (the credentials match `appsettings.Development.json`, they are dummy
   values for local development only). It uses host port **5433** so it does not clash with a PostgreSQL
   installed directly on the machine or the one from `docker compose`:

   ```sh
   docker run -d --name questclass-postgres -e POSTGRES_USER=questclass -e POSTGRES_PASSWORD=questclass -e POSTGRES_DB=questclass -p 5433:5432 postgres:17-alpine
   ```

   Later just `docker start questclass-postgres`.

2. Start the test LDAP directory (from the repository root; it is the `ldap` service of the shared
   `docker-compose.yml`, test accounts in `infra/ldap/*.csv`, every password `haslo`):

   ```sh
   cp .env.example .env
   docker compose up -d ldap
   ```

3. Create or update the database tables (migrations are never applied automatically on startup):

   ```sh
   dotnet tool restore
   dotnet ef database update --project src
   ```

4. Run the API from `services/core`:

   ```sh
   dotnet run --project src
   ```

| What | URL |
|---|---|
| API docs (Swagger UI) | http://localhost:5069/api/core/swagger |
| OpenAPI document | http://localhost:5069/api/core/swagger/v1/swagger.json |
| Liveness check (process is up) | http://localhost:5069/health/live |
| Readiness check (database is reachable) | http://localhost:5069/health/ready |

## Tests and formatting

```sh
dotnet test                                # unit + integration tests
dotnet format --verify-no-changes          # code style check (the same one CI runs)
dotnet format                              # fix code style
```

Integration tests need **Docker running**. They start a throwaway PostgreSQL container
(Testcontainers), apply the real migrations to it and run the whole API in memory with
`WebApplicationFactory`. Tables are emptied before every test (Respawn), and the container is removed
after the run. The local `questclass-postgres` database is never touched by tests.

## Database migrations

`dotnet-ef` is pinned in `dotnet-tools.json`; run `dotnet tool restore` once. From `services/core`:

| Task | Command |
|---|---|
| Add a migration after changing entities or configurations | `dotnet ef migrations add <Name> --project src --output-dir Common/Persistence/Migrations` |
| Apply migrations to the database from `ConnectionStrings:Core` | `dotnet ef database update --project src` |
| Check that no model change is missing a migration (CI) | `dotnet ef migrations has-pending-model-changes --project src` |
| SQL script for a database administrator | `dotnet ef migrations script --project src --idempotent` |

Migration files are generated code: do not edit them by hand and do not reformat them.

## Structure

```
QuestClass.Core.slnx
src/                        QuestClass.Core (web API)
  Common/
    Api/                    ApiControllerBase, ValidationFilter, GlobalExceptionHandler, AddApi()
    Configuration/          options classes and their validators
    Persistence/            CoreDbContext, entity configurations, soft delete, AddPersistence()
    Results/                Result, Error, ErrorType
  Entities/                 database entities (User, Role, ...)
  Repositories/             IXxxRepository + EF Core implementation
  Features/<Feature>/
    <Use case>/             one folder per endpoint: XxxEndpoint, XxxRequest, XxxHandler, XxxValidator
    Shared/                 code used by several use cases of the feature
    <Feature>ServiceCollectionExtensions.cs
                            Add<Feature>Feature(): registers the feature's handlers and services
  Program.cs                logging, the Add...() calls and the HTTP pipeline only
tests/
  QuestClass.Core.UnitTests/
  QuestClass.Core.IntegrationTests/
```

The service uses **vertical slices**: everything one endpoint needs lives in its own folder under
`Features/`. Code shared by several slices goes to `Features/<Feature>/Shared/`.

## Conventions

- **One controller class per endpoint**, derived from `ApiControllerBase` (e.g. `LoginEndpoint`).
- **Registration:** a new handler is registered in its feature's `<Feature>ServiceCollectionExtensions`, a new
  repository in `AddPersistence()`; a new feature adds one `Add<Feature>Feature()` call to `Program.cs`.
- **Handlers** return `Result` / `Result<T>` instead of throwing for expected failures. The endpoint calls
  `HandleFailure(result)`, which maps `ErrorType` to the HTTP status:

  | ErrorType | Status |
  |---|---|
  | `Validation` | 400 |
  | `Unauthorized` | 401 |
  | `Forbidden` | 403 |
  | `NotFound` | 404 |
  | `Conflict` | 409 |
  | `TooLarge` | 413 |

- **Request validation** lives only in FluentValidation validators. They are picked up automatically and
  run before the endpoint by `ValidationFilter`.
- **Every error** is returned as RFC 9457 problem details (`application/problem+json`) with `title`,
  `status`, `detail`, `instance` and `traceId`. Unhandled exceptions become a generic 500 without
  internal details.
- **Database access** goes through repositories only; handlers never use `CoreDbContext` directly.
- **Soft delete:** an entity that implements `ISoftDeletable` is never physically deleted. `Remove` +
  `SaveChanges` only marks it, and it is hidden from all queries by the `SoftDelete` query filter
  (`IgnoreQueryFilters([QueryFilters.SoftDelete])` to see it). Never use `ExecuteDelete` on such entities:
  it bypasses the soft delete interceptor.
- Tables and columns use `snake_case` (`core.users.first_name`).
- Code style is enforced by `.editorconfig` (block-scoped namespaces, braces, `_camelCase` private fields).

## Behind nginx

All API routes, including Swagger, already start with `/api/core`. The reverse proxy must forward
`/api/core/` to this service **without stripping the prefix**. `/health/live` is outside the prefix on
purpose: `/health/live` and `/health/ready` are meant for container health checks inside the Docker
network, not for the public proxy.

## Configuration

Settings come from `appsettings.json` and can be overridden with environment variables, using `__` as the
section separator (for example `Serilog__MinimumLevel__Default=Debug`). The service refuses to start when
a required setting is missing or invalid.

| Environment variable | Required | Example |
|---|---|---|
| `ConnectionStrings__Core` | yes | `Host=postgres;Port=5432;Database=questclass;Username=core_user;Password=...` |
| `Ldap__Host` | yes | `ldap` |
| `Ldap__Port` | no (389) | `636` |
| `Ldap__UseSsl` | no (false) | `true` — use LDAPS for a real directory, the password travels to it |
| `Ldap__BaseDn` | yes | `dc=labs,dc=questclass,dc=test` |
| `Ldap__BindTemplate` | no (`uid={login},ou=people,{baseDn}`) | `{login}@labs.example` (Active Directory UPN) |
| `Ldap__UserFilterTemplate` | no (`(uid={login})`) | `(sAMAccountName={login})` (Active Directory) |
| `Ldap__FirstNameAttribute` / `Ldap__LastNameAttribute` | no (`givenName` / `sn`) | |
| `Ldap__TimeoutSeconds` | no (5) | |
| `Jwt__Secret` | yes, at least 32 bytes, **shared with the game service** | a long random string |
| `Jwt__Issuer` / `Jwt__Audience` | no (`questclass-core` / `questclass`), shared with the game service | |
| `Jwt__AccessTokenLifetimeMinutes` | no (15), at most 480 | |
| `Bootstrap__AdminLogins` | no (none) | `admin` — comma-separated logins that become admins on their first login |
| `RateLimiting__LoginPermitsPerMinute` | no (20) | login attempts per client IP per minute |
| `RefreshToken__SessionLifetimeHours` | no (8), 1–8 | how long a login session lasts; refreshing does not extend it |
| `RefreshToken__ReuseGracePeriodSeconds` | no (30), 0–300 | a just-rotated cookie arriving again within this time is not treated as theft |
| `Media__Root` | no (`media`, next to the app) | `/app/media` — directory of uploaded course files, banners and hand-ins (the `core-media` volume in Docker) |
| `Game__BaseUrl` | no (`http://game:8000`) | Game's own address; nginx does not expose its internal endpoints |
| `Game__ServiceToken` | no (none) | the secret shared with the game service (`GAME_SERVICE_TOKEN` in `.env`); without it no points are sent to Game |

## Authentication

- Every endpoint requires a valid access token (`Authorization: Bearer <token>`) unless it is marked
  `[AllowAnonymous]`. Role checks: `[Authorize(Policy = AuthPolicies.Admin)]` (also `Teacher`, `Student`).
- Access tokens are HS256 JWTs. Claims: `sub` (user id), `login`, `name`, `role` (`student` / `teacher` /
  `admin`), `jti`, plus `iss`, `aud`, `iat`, `nbf`, `exp`. The game service validates them with the same
  secret, issuer and audience.
- In Swagger UI use the **Authorize** button and paste the `accessToken` returned by the login endpoint.

### Login (`POST /api/core/auth/login`)

1. The LDAP directory checks the password (it is never stored). Wrong password or unknown login → `401`.
2. Only accounts imported from CSV may log in. Valid in LDAP but not imported → `403`.
3. First and last name are refreshed from LDAP on every login; the role always comes from the database.
4. Returns `{ accessToken, user: { id, login, displayName, role } }` and starts a session: sets the refresh
   cookie (see below), valid for `RefreshToken__SessionLifetimeHours` (8 h).

**First admin.** Accounts are created only by CSV import, which needs an admin. A login listed in
`Bootstrap__AdminLogins` that passes LDAP and has never existed in the database is created as an admin on
its first login (locally: `admin` / `haslo`). A deleted account is never recreated this way.

**Rate limit.** Login attempts are limited per client IP (`429` when exceeded). Behind nginx the client IP
is taken from `X-Forwarded-For`.

### Session: refresh token (`POST /api/core/auth/refresh`, `POST /api/core/auth/logout`)

The access token lives 15 minutes; the session lives up to 8 hours thanks to a refresh token.

- **Where it is.** Only in the cookie `qc_refresh`: `HttpOnly` (JavaScript cannot read it, so XSS cannot steal
  it), `Secure`, `SameSite=Strict`, `Path=/api/core/auth` (the browser sends it to the auth endpoints only).
  Browsers treat `http://localhost` as secure, so it also works locally. The database stores only its
  SHA-256 hash.
- **Refresh.** `POST /api/core/auth/refresh` with no body and no `Authorization` header (the browser sends the
  cookie) returns `{ accessToken, user }` like login and replaces the cookie (**rotation**). The user is read
  from the database again, so a changed role or a deleted account takes effect at the next refresh.
  Refreshing never moves the end of the session.
- **Theft detection.** A rotated cookie that comes back means someone has a copy: every session of that user
  ends (`401`). Exception: within `ReuseGracePeriodSeconds` (30 s) of the rotation it is two tabs refreshing
  at once, so it gets a new access token and the cookie is left alone.
- **Failure.** Missing, unknown, expired, logged-out or reused cookie → `401` `Auth.InvalidRefreshToken`, and
  the cookie is removed. The frontend then shows the login page.
- **Logout.** `POST /api/core/auth/logout` revokes the cookie's session and removes the cookie (`204`). It needs
  no access token and can be called twice. Other sessions of the user (other devices) stay.

In Swagger UI: log in, then call refresh or logout directly; the browser sends the cookie by itself.

## Account import (`POST /api/core/admin/users/import`, admin only)

Accounts are created only this way (FR-04). Upload the CSV as `multipart/form-data`, field `file`:

```csv
login,first_name,last_name,role
jkowalski,Jan,Kowalski,teacher
anowak,Anna,Nowak,student
```

- First line is the header (any letter case); delimiter `;` when the header has it, otherwise `,`; values may
  be quoted as Excel writes them. The file must be **UTF-8** (in Excel: "CSV UTF-8"), at most **1 MB**.
- Roles: `student`, `teacher`, `admin`. Logins are stored lower-case.
- The answer lists every row: `created` (line, login, displayName, role) and `skipped` (line, login, reason).
  Reasons: `missing_field`, `invalid_login` (characters other than letters, digits, `.`, `_`, `-`),
  `invalid_role`, `duplicate_in_file`, `already_exists`. Importing the same file again creates nothing.
- A deleted account in the file is **restored** (same id) and reported as created.
- The whole file is saved in one transaction.
- Errors: `400` no file / wrong header / not UTF-8, `401` no token, `403` not an admin, `413` file too large.

[`infra/ldap/sample-import.csv`](../../infra/ldap/sample-import.csv) is a ready file with the test accounts of
the local LDAP: log in as `admin` / `haslo` (bootstrap admin) and import it to get teachers and students.

## Teacher role (`PUT /api/core/admin/users/{login}/role`, admin only)

The admin grants or takes away the teacher role of an existing account (FR-05): `{ "role": "teacher" }` or
`{ "role": "student" }`. Shapes and status codes: [`docs/api.md`](../../docs/api.md#teacher-role).

- The administrator role never changes here (`409 Users.AdminRoleLocked`); admins come only from
  `Bootstrap__AdminLogins`.
- A teacher with active (not archived) groups keeps the role (`409 Users.TeacherHasActiveGroups`), and a student who
  is a member of an active group does not become a teacher (`409 Users.StudentInActiveGroups`); `detail` says how many
  groups are in the way.
- Only the `role` column is written. The new role is in the token at the latest after the next refresh (refresh and
  `/auth/me` read the role from the database). Until then an old teacher token still passes the `Teacher` policy, so
  `POST /api/core/groups` checks the role in the database too (`403 Groups.TeacherOnly`): a former teacher cannot start
  a new active group.

## Groups (`/api/core/groups`, teacher only)

A teacher creates groups and sees only their own (FR-06, FR-07). Shapes and status codes: [`docs/api.md`](../../docs/api.md#groups).

- `POST /api/core/groups` creates an empty group (`201`); `GET /api/core/groups` lists the caller's active groups with
  their number of students (`?archived=true`: only the archived ones); `GET /api/core/groups/{groupId}` returns one
  group with its students; `PATCH /api/core/groups/{groupId}` `{ name }` renames it.
- **Archiving** (`POST /api/core/groups/{groupId}/archive`, FR-06) sets `groups.archived_at`; there is no way back. An
  archived group stays readable everywhere (detail, roster, the students' `/me/groups`, so game and the CSV export keep
  working) and carries `archivedAt`, but renaming it or changing its students answers `409 Groups.Archived`. Renaming
  and archiving write only their own column with a conditional `UPDATE`, so a group archived a moment earlier is not
  renamed, and archiving twice keeps the first time.
- `GET /api/core/students?query=` finds student accounts to add; `POST /api/core/groups/{groupId}/students`
  `{ studentId }` adds one (`201`, or `200` when already in the group: never a duplicate, also under concurrent
  requests); `DELETE /api/core/groups/{groupId}/students/{studentId}` removes one (`204`, also when not in the group).
  Only active student accounts can be added: teachers, admins and deleted accounts get `404 Groups.StudentNotFound`.
- **Search** ignores letter case and Polish diacritics. `core.users.search_text` is a column generated by PostgreSQL
  (`lower(translate(login || ' ' || first_name || ' ' || last_name, 'ąć…', 'ac…'))`, see `SearchText`), so it follows
  every import, login and restore by itself; the query is folded the same way in C#. No `unaccent` extension is
  needed, which `core_user` could not install. `%` and `_` in a query are matched literally.
- **Another teacher's group is `404`**, the same as a missing one, so a teacher cannot even learn that it exists. The
  game service relies on this: it calls `GET /api/core/groups/{groupId}` with the user's token to check ownership.
- Tables: `groups` (soft-deleted like users) and `group_members`, whose key is the pair (group, student): a student
  can be in many groups, but in one group only once. Deleted student accounts are left out of lists and counts.
- Names (groups, students) are sorted with the Polish ICU collation `pl-x-icu` (`Collations.Polish`). The default
  collation of the Alpine PostgreSQL image sorts by bytes and would put "algorytmy" and "Ćwiczenia" after "Zajęcia".

## Course (`/api/core/groups/{groupId}/course`)

The group is the course (SCRUM-42): its teacher edits it, its students read it. Shapes and status codes:
[`docs/api.md`](../../docs/api.md#course); the frontend contract is `frontend/src/api/course.ts`.

- Tables: `courses` (the details and the banner, key = group id, written the first time the teacher saves either;
  breaks are a `jsonb` column), `course_sections`, `course_activities` (deleted with their section) and `course_announcements`. Sections and
  activities keep a `position`; the order endpoints rewrite it for the whole list.
- `CourseAccess` decides who may read (`GET`, the group's teacher or a member student) and who may change (the teacher of
  an active group); the endpoints' policies keep admins (and students, for changes) out with `403`.
- A student never receives a hidden activity. Ids of another course's sections, activities or announcements are `404`
  even through the teacher's own course.
- **Uploaded files** (file activities, banners) live in `Media__Root` (`IMediaStorage`, `Common/Storage`); in Docker
  that is the `core-media` volume at `/app/media`, locally `media/` next to the app (git-ignored). A file is stored as
  `activities/<random>.<ext>`, `banners/<random>.<ext>` or `submissions/<random>.<ext>`, never under the client's name; the row keeps the key, the
  original name, size and the type the server chose. The type is decided by `FileTypes` from the extension and the
  first bytes. Files are removed after their row: a failed delete only leaves a harmless orphan.
- A file activity is created at the address of the others but as multipart: `CreateFileActivityEndpoint` and
  `CreateActivityEndpoint` share the route and are told apart by `[Consumes]`. Swagger shows both bodies on one
  operation (`AlsoConsumesFormAttribute`).
- Upload requests may be up to 21 MB (`MediaLimits`, the same as nginx's `client_max_body_size`). nginx answers a
  larger one `413` before core sees it; sent to core directly, core stops reading it and answers `400`.
- Banners are served by `GET /api/core/media/banners/{name}` without a token, because an `<img>` cannot send one; the
  random name is the only way to reach the file. `GET /groups` and `GET /me/groups` carry each group's `banner`.
- PATCH bodies use `Optional<T>` (`Common/Api`): a property that was not sent is told apart from one sent as `null`,
  so `"endsAt": null` can remove a meeting's end. Rules that need the stored activity are checked in the handler and
  reported like validation errors (`Error.InvalidField` → `errors.{Field}`).

## Course assignments (`…/course/activities/{activityId}/submission(s)`)

An `assignment` activity takes students' work and the teacher's grades (SCRUM-44). Shapes and status codes:
[`docs/api.md`](../../docs/api.md#course-assignments); the frontend contract is `frontend/src/api/assignments.ts`.

- Tables: `assignment_submissions` (key = activity id + student id; the hand-in and the grade in one row) and
  `assignment_submission_files`. Both go with their activity. The assignment's own fields (`due_at`, `max_points`,
  `late_allowed`) are columns of `course_activities`, required for that kind by a check constraint.
- `AssignmentAccess` reuses `CourseAccess`: the student endpoints are for members, the list, downloads and grades for
  the group's teacher. `SubmissionRules` holds the two locks (graded work, the deadline without late work), and
  `SubmissionStatuses` derives `none`/`submitted`/`late`/`graded`, so moving the deadline needs no data change.
- Hand-in files are stored as `submissions/<random>.<ext>` with the course file rules. A hand-in may carry 5 files of
  20 MB, so its request limit is 101 MB (`MediaLimits.SubmissionRequestMaxBytes` and its own nginx `location`).
- Concurrent changes to one work use PostgreSQL's `xmin` as a concurrency token (`Version`); the loser gets
  `409 Assignments.ChangedMeanwhile`. Times are stored at microsecond precision (`DatabaseTime`), so a response shows
  what later reads return.
- **Game points.** `AssignmentRewards` gives Game the points above `rewarded_points` through `IGameRewards`
  (`Common/Game`; `HttpGameRewards` calls Game's internal endpoint with the service token and waits at most 5 s). The
  reward is saved with the grade (`pending_reward_*`), sent, and moved to `rewarded_points` once Game confirms it. A lost
  answer therefore cannot give points twice: the next grade repeats the same reward under the same key
  (`assignment:{activity}:{student}:{total}`), which Game counts once, and only then sends a raise. Integration tests
  replace the port with `FakeGameRewards`.

## Course quizzes (`…/activities/{activityId}/quiz`, `/api/core/me/quizzes/{activityId}`)

A `quiz` activity is a test graded by the server (SCRUM-46). Shapes, status codes and the grading rules:
[`docs/api.md`](../../docs/api.md#course-quizzes); the frontend contract is `frontend/src/api/quizzes.ts`.

- Tables: `quizzes` (1:1 with the activity, created with it: the rules, the number of questions and the sum of their
  points), `quiz_questions` (the options are a `jsonb` column), `quiz_attempts` (the answers are `jsonb`) and
  `quiz_rewards`. All go with the activity. The closing time is the activity's `due_at`.
- `QuizAccess` builds on `CourseAccess`. The answer key never leaves before the review: a running attempt uses its own
  response types (`QuizAttemptSheetResponse`), which have no field for it.
- **One change at a time.** Saving the quiz and starting, saving and submitting an attempt run in
  `IQuizRepository.ChangeAsync`: a transaction that locks the activity's row. So nobody starts an attempt while its
  questions change, two clicks start or submit only one attempt, and a late autosave cannot overwrite a submitted one.
  The lock is per quiz and held for a few short queries; Game is never called under it.
- The rules are pure functions: `QuizRules` (window, deadline, review) and `QuizScoring` (points, score).
- **Time running out.** `QuizAttemptCloser` grades an attempt with its saved answers 30 s after the deadline. Every
  quiz endpoint does it first for the attempts it is about to read, and `QuizSweepService` every minute for all of them,
  so a closed browser changes nothing. The course page does not: there the result can be a minute late.
- **Game points.** `QuizRewards` works like `AssignmentRewards`: the reward is saved with the grade, sent after the
  transaction under the key `quiz:{activity}:{student}:{total}` and confirmed. What Game has not confirmed is sent again by
  the same minute sweep.
- Tests run `QuizSweep` themselves; `CoreApiFactory` removes the hosted service.

## Student profile, student groups and roster

Shapes and status codes: [`docs/api.md`](../../docs/api.md#student-profile-student-groups-and-group-roster).

- `GET`/`PUT /api/core/me/profile` (student only) read and set the caller's nickname (FR-21), the only name other
  students see. Rules live in `User.IsValidNickname`: trimmed and composed to NFC, 3–24 letters/digits of any script,
  spaces, `_`, `-`, `.`, starting and ending with a letter or digit.
- **Unique ignoring letter case.** `core.users.nickname_key` is a column generated by PostgreSQL,
  `lower(nickname COLLATE "und-x-icu")` (ICU, so it lowers every script, not only ASCII), with a unique index. The
  index is the only check, so two students racing for one nickname cannot both get it: the loser gets `409`.
- **NFC needs ICU in .NET too.** The Alpine .NET images run in globalization invariant mode, where `string.Normalize`
  silently returns its input. The `Dockerfile` therefore installs `icu-libs` and turns the invariant mode off, so the
  container composes nicknames to NFC like the tests do.
- `PUT /api/core/me/avatar` (student only) sets `{ "avatar": "fox" }` from the ready-made set in `Entities/Avatars.cs`,
  or removes it with `null`. Only the key is stored (`users.avatar`); there are no uploads (anonymity, NFR-03). The
  avatar is written with a one-column `UPDATE` and the nickname only as a changed property, so saving one never
  overwrites the other with a value read before a concurrent change.
- `GET /api/core/me/groups` (student only) lists the caller's groups; it uses the index on `group_members.student_id`.
- `GET /api/core/groups/{groupId}/roster` (the group's teacher or a student in it, policy `TeacherOrStudent`) returns
  `[{ studentId, nickname, avatar }]`, never names or logins. Anyone else gets `404`, like for a missing group; the
  game service uses it for membership checks and rankings.

All tables of the service, including the EF Core migrations history, live in the `core` PostgreSQL schema.
