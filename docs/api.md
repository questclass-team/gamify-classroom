# API contract

The public API is served through the nginx gateway at `http://localhost:8080`.
The service prefix is kept in the request path:

| Service | Prefix | API documentation |
|---|---|---|
| Core | `/api/core/` | `/api/core/swagger` |
| Game | `/api/game/` | `/api/game/docs/` |

## Authentication

Protected endpoints use the HTTP header:

```http
Authorization: Bearer <access-token>
```

The Game service verifies, but does not issue, access tokens. The current
verification contract is:

| JWT field | Required value / meaning |
|---|---|
| `alg` | `HS256` |
| `iss` | `questclass-core` |
| `aud` | `questclass` |
| `sub` | User identifier |
| `login` | LDAP login |
| `name` | Display name |
| `role` | `student`, `teacher` or `admin` |
| `iat` | Issued-at timestamp |
| `nbf` | Not-before timestamp |
| `exp` | Expiration timestamp |
| `jti` | Token identifier |

Core signs the token with the shared `Jwt__Secret` value. Game receives the
same value as `JWT_SECRET`. The secret must never be committed to the
repository.

## Core service

Errors are RFC 9457 problem details (`application/problem+json`, fields `type`, `title`, `status`,
`detail`, `instance`, `traceId`). Full schemas: `/api/core/swagger`. The frontend's TypeScript types for these
endpoints are in `frontend/src/api/types.ts`.

### Session

The access token (JWT above) lives 15 minutes. Login also sets the refresh cookie `qc_refresh` (HttpOnly,
Secure, SameSite=Strict, path `/api/core/auth`); the session lasts at most 8 hours from login. Browsers accept
the Secure cookie on `https://` and on `http://localhost` only.

| Endpoint | Auth | Request | Responses |
|---|---|---|---|
| `POST /api/core/auth/login` | none | `{ "login", "password" }` (LABS / test LDAP) | `200 { accessToken, user }` + cookie; `400` invalid input; `401` wrong login or password; `403` valid LDAP account that was not imported; `429` too many attempts from this address |
| `POST /api/core/auth/refresh` | refresh cookie | no body | `200 { accessToken, user }` + new cookie (rotation); `401` session ended (expired, logged out or reused cookie) |
| `POST /api/core/auth/logout` | refresh cookie | no body | `204` (also when already logged out); other devices stay logged in |
| `GET /api/core/auth/me` | Bearer | — | `200 user`; `401` no valid token or the account no longer exists |

`user` is `{ "id": "<uuid>", "login": "jkowalski", "displayName": "Jan Kowalski", "role": "teacher" }`.
The role and the account are read from the database on every refresh and `/me`, so a changed role or a deleted
account takes effect without logging in again.

A refresh cookie that was already rotated and comes back after 30 seconds is treated as stolen: every session
of that user ends.

### Account import

`POST /api/core/admin/users/import` — admin only, `multipart/form-data` with the CSV in the field `file`
(UTF-8, at most 1 MB):

```csv
login,first_name,last_name,role
jkowalski,Jan,Kowalski,teacher
```

Response `200`:

```json
{
  "created": [{ "line": 2, "login": "jkowalski", "displayName": "Jan Kowalski", "role": "teacher" }],
  "skipped": [{ "line": 3, "login": "anowak", "reason": "already_exists" }]
}
```

Skip reasons: `missing_field`, `invalid_login`, `invalid_role`, `duplicate_in_file`, `already_exists`. Errors:
`400` no file / wrong header / not UTF-8, `401`, `403` not an admin, `413` file larger than 1 MB.

### Teacher role

`PUT /api/core/admin/users/{login}/role` — admin only (FR-05). `{login}` is the account's LABS login in any letter
case. Request `{ "role": "teacher" }` grants the teacher role, `{ "role": "student" }` takes it away.

| Response | When |
|---|---|
| `200 UserAccount` | the role is changed, or it already was the requested one (nothing changes) |
| `400` (`errors.Role`) | the role is not `teacher` or `student` (also `admin`: the administrator role is never granted here) |
| `401` / `403` | no token / the caller is not an admin |
| `404 Users.NotFound` | no account with this login, or it was deleted |
| `409 Users.AdminRoleLocked` | the account is an admin: that role never changes |
| `409 Users.TeacherHasActiveGroups` | the teacher still has groups that are not archived; `detail` gives their number |
| `409 Users.StudentInActiveGroups` | the student is a member of a group that is not archived; `detail` gives their number |

Archived groups do not block either change. The new role is in the user's token at the latest after the next refresh
(`/auth/me` shows it at once). Until then an old teacher token still opens the teacher endpoints, but creating a group
reads the role from the database and answers `403 Groups.TeacherOnly`, so a former teacher cannot start an active group.

```json
// UserAccount: the same shape as `user` in the session responses
{ "id": "<uuid>", "login": "jkowalski", "displayName": "Jan Kowalski", "role": "teacher" }

// 409 when the teacher still has active groups
{ "title": "Users.TeacherHasActiveGroups", "status": 409, "detail": "The teacher still has 2 active group(s). Archive them before taking the teacher role away." }
```

### Accounts

Admin only (FR-04); `{login}` is the LABS login in any letter case.

`GET /api/core/admin/users?query=&role=&lastLoginBefore=&neverLoggedIn=&status=active&page=1&pageSize=25` — every filter
may be left out. `query` (at most 100 characters) is part of the login or of "First Last", letter case and Polish letters
ignored; `role` is `admin`, `teacher` or `student`; `lastLoginBefore` (ISO 8601) keeps accounts that last signed in before
it, so never signed in ones are left out, and it cannot go with `neverLoggedIn=true`; `status` is `active` (default) or
`deleted`; `pageSize` is 1–100. Order: last name, first name, login, the Polish way.

```json
{
  "items": [
    {
      "id": "<uuid>", "login": "kwojcik", "displayName": "Katarzyna Wójcik", "firstName": "Katarzyna",
      "lastName": "Wójcik", "role": "student", "createdAt": "2026-10-01T08:00:00+00:00",
      "lastLoginAt": "2026-12-20T09:12:00+00:00", "deletedAt": null
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 25
}
```

`createdAt` is when the account was imported (or created as the first admin). Errors: `400` with `errors.Query` / `Role` /
`LastLoginBefore` (also `LastLoginBefore cannot be combined with NeverLoggedIn.`) / `NeverLoggedIn` / `Status` / `Page` /
`PageSize`, `401`, `403` not an admin.

| Request | Response |
|---|---|
| `GET /api/core/admin/users/{login}` | `200 AdminUserDetail`, also of a deleted account; `404 Users.NotFound` |
| `DELETE /api/core/admin/users/{login}` | `204`, also when it already was deleted; `404 Users.NotFound`; `409 Users.AdminRoleLocked` (admin accounts, one's own too, are never deleted); `409 Users.TeacherHasActiveGroups` (`detail` gives their number) |
| `POST /api/core/admin/users/{login}/restore` | `200 AdminUserDetail` (an active account comes back unchanged); `404 Users.NotFound` |

```json
// AdminUserDetail: the list item and the groups it leads (teacher) or attends (student), active ones first
{ "id": "<uuid>", "login": "kwojcik", "...": "...", "deletedAt": null,
  "groups": [{ "id": "<uuid>", "name": "Algorytmy", "relation": "student", "archivedAt": null }] }
```

Deleting is a soft delete: the account can no longer sign in (`403 Auth.AccountNotImported`, logged as `login_failed` with
reason `account_deleted`), its refresh tokens are revoked so its sessions end, and it leaves the active list and the student
search. Its group memberships and game history stay. An access token already issued works until it expires (at most 15
minutes), as after a role change. Restoring does not bring the ended sessions back; the account signs in again with its
role, groups and nickname. Both write `account_deleted` / `account_restored` to the event log.

Changing the role of many accounts at once uses `PUT …/users/{login}/role` for each of them. The CSV import history is
`GET /api/core/admin/events?type=accounts_imported`.

### Event log

What admins can look back at (NFR-02): every entry says what happened, when, who did it and to what. Entries are only
added, never changed. An entry is saved in the same transaction as the change it records, so the log never shows a change
that did not happen, nor misses one that did.

| `type` | Written by | `actorLogin` | `target` | `details` |
|---|---|---|---|---|
| `login_failed` | `POST /auth/login` refused (`401` / `403`) | `null` | none | `{ login, reason }`, reason `invalid_credentials` / `account_not_imported` / `account_deleted` |
| `accounts_imported` | the CSV import, also one that added nobody | admin | `import`, label = file name | `{ fileName, added, skipped }` |
| `role_changed` | the teacher role endpoint, only when the role really changes | admin | `user` | `{ from, to }` |
| `group_archived` | archiving a group, only the first time | teacher | `group`, label = group name | `{}` |
| `system_message_changed` | publishing or removing the system message | admin | `system_message` | `{ action: "published", text, level, expiresAt }` or `{ action: "removed" }` |
| `account_deleted`, `account_restored` | deleting and restoring an account, only when it changes | admin | `user` | `{}` |
| `group_restored` | reserved: no endpoint restores a group yet | | | |

`GET /api/core/admin/events?type=&actor=&from=&to=&page=1&pageSize=50` — admin only. Newest first. Every filter may be
left out: `type` is one type or several separated by commas, `actor` a login in any letter case, `from` / `to` ISO 8601
times of the range [from, to) (a time without an offset is UTC), `page` from 1, `pageSize` 1–200.

```json
{
  "items": [
    {
      "id": "<uuid>",
      "at": "2026-12-21T10:15:00+00:00",
      "type": "role_changed",
      "actorLogin": "admin",
      "actorName": "Anna Administratorka",
      "targetType": "user",
      "targetId": "<uuid>",
      "targetLabel": "Katarzyna Wójcik (kwojcik)",
      "details": { "from": "student", "to": "teacher" }
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 50
}
```

`actorName` is how the account is called now (also a deleted one); `targetLabel` is how the target was called at the time.
A page past the end has no items and the same `total`. Errors: `400` with `errors.Type` / `Actor` / `From` / `To`
(`To must be later than From.`) / `Page` / `PageSize`, `401`, `403` not an admin.

`GET /api/core/admin/events/export.csv` — the same filters without pages, as the file `zdarzenia-<RRRR-MM-DD>.csv` in the
format of the other exports: UTF-8 with BOM, `;`, CRLF, columns `Data; Rodzaj; Kto; Czego dotyczy; Szczegóły`, times in
Europe/Warsaw, Polish names and a one-sentence summary of `details`. A cell that starts with `=`, `+`, `-` or `@` gets an
apostrophe in front, so a spreadsheet does not run it as a formula (a group name is written by a teacher).

### System message

One message at a time, shown to every signed-in user until it expires (a planned break, a known problem).

| Request | Who | Response |
|---|---|---|
| `GET /api/core/system-message` | any signed-in user | `200 SystemMessage`, or `204` when there is none or it has expired |
| `PUT /api/core/admin/system-message` `{ text, level, expiresAt }` | admin | `200 SystemMessage`; replaces the current one |
| `DELETE /api/core/admin/system-message` | admin | `204`, also when there is none |

```json
// SystemMessage
{ "text": "Przerwa techniczna w sobotę 8:00–10:00.", "level": "warning", "expiresAt": "2026-12-27T10:00:00+00:00",
  "updatedAt": "2026-12-21T10:15:00+00:00", "updatedBy": "Anna Administratorka" }
```

`text` is plain text, 1–300 characters after trimming; `level` is `info` or `warning`; `expiresAt` must be in the future
and at most 30 days from now. Errors: `400` with `errors.Text` / `Level` / `ExpiresAt`, `401`, `403` not an admin (PUT,
DELETE). Every publish and every removal of an existing message writes `system_message_changed` to the event log.

### Admin Kokpit counts

`GET /api/core/admin/stats` — admin only:

```json
{
  "accounts": { "total": 42, "admins": 1, "teachers": 3, "students": 38, "deleted": 2, "neverLoggedIn": 5 },
  "groups": { "active": 4, "archived": 1 },
  "activeUsers": { "last7Days": 20, "last30Days": 31 }
}
```

`total` and the roles count accounts that are not deleted; `deleted` counts the deleted ones; `neverLoggedIn` and
`activeUsers` (last sign-in within 7 / 30 days, by `lastLoginAt`) count only accounts that are not deleted. Deleted groups
are not counted.

`GET /api/core/admin/groups?ids=<uuid>,<uuid>` — admin only, 1–50 ids (`400 errors.Ids` otherwise). The game reports its
most active groups by id; this names them. Unknown, malformed and deleted ids are left out; the rest come in the order
asked.

```json
[{ "id": "<uuid>", "name": "Algorytmy", "teacherName": "Jan Kowalski", "studentCount": 24, "archivedAt": null }]
```

`studentCount` leaves out deleted student accounts; `teacherName` names the teacher also after their account was deleted.

### Groups

Teacher only (`403` for students and admins, `401` without a token). A teacher sees and changes only their own groups:
another teacher's group answers `404`, exactly like a group that does not exist.

| Endpoint | Request | Responses |
|---|---|---|
| `POST /api/core/groups` | `{ "name" }` — 1–100 characters after trimming, need not be unique | `201 GroupSummary` + `Location: /api/core/groups/{id}`; `400` empty or too long name; `403 Groups.TeacherOnly` the account is no longer a teacher (the token is older than a role change) |
| `GET /api/core/groups` | — | `200 GroupSummary[]`, the caller's **active** groups in Polish alphabetical order |
| `GET /api/core/groups?archived=true` | — | `200 GroupSummary[]`, only the caller's **archived** groups, same order; `400` when `archived` is not `true`/`false` |
| `GET /api/core/groups/{groupId}` | — | `200 GroupDetail`, archived groups too; `404` missing, deleted, another teacher's group, or an id that is not a UUID |
| `PATCH /api/core/groups/{groupId}` | `{ "name" }` — same rules as when creating | `200 GroupDetail` with the new name (trimmed); `400` empty or too long name (`errors.Name`); `404` group not the caller's; `409 Groups.Archived` the group is archived |
| `POST /api/core/groups/{groupId}/archive` | — | `200 GroupDetail` with `archivedAt` set; archiving again returns it unchanged with the first time; `404` group not the caller's |
| `POST /api/core/groups/{groupId}/students` | `{ "studentId" }` | `201 GroupStudent` added; `200 GroupStudent` already in the group (nothing changes, never a duplicate); `400` no `studentId`; `404` group not the caller's (`Groups.NotFound`) or the id is not an existing student account (`Groups.StudentNotFound`); `409 Groups.Archived` the group is archived |
| `DELETE /api/core/groups/{groupId}/students/{studentId}` | — | `204`, also when the student was not in the group; `404` group not the caller's; `409 Groups.Archived` the group is archived. The account and other groups are not touched |
| `GET /api/core/students?query=` | part of a login or of "First Last" | `200 StudentSummary[]`: student accounts only, letter case and Polish diacritics ignored (`wojcik` finds "Wójcik"), alphabetical, at most 10; empty for a query shorter than 2 characters; `400` query longer than 100 characters |

A student can be in many groups. Students already in a group are still returned by the search; the frontend marks
them.

**Archiving (FR-06).** When a course ends, the teacher archives its group. There is no way back. An archived group:

- leaves `GET /api/core/groups` and is listed with `?archived=true` instead;
- stays readable with its students and roster: `GET /groups/{groupId}`, `GET /groups/{groupId}/roster` and the students'
  `GET /me/groups` still return it, with `archivedAt` set, so game data and the CSV export keep working;
- is read-only: renaming it and adding or removing students answer `409 Groups.Archived` with the reason in `detail`.

`archivedAt` is `null` for an active group in every response that has it. `banner` (in `GroupSummary` and `MyGroup`)
is the course banner, `{ url, focusX, focusY }`, or `null` while the group shows its generated cover (see
[Course](#course)).

```json
// GroupSummary
{ "id": "<uuid>", "name": "Algorytmy – grupa 1", "studentCount": 12, "createdAt": "2026-11-18T09:00:00+00:00", "archivedAt": null, "banner": null }

// GroupDetail: students in Polish alphabetical order of their names
{
  "id": "<uuid>",
  "name": "Algorytmy – grupa 1",
  "createdAt": "2026-11-18T09:00:00+00:00",
  "archivedAt": null,
  "students": [{ "id": "<uuid>", "login": "kwojcik", "displayName": "Katarzyna Wójcik", "addedAt": "2026-11-18T10:15:00+00:00" }]
}

// GroupStudent: one item of GroupDetail.students
// StudentSummary: { "id": "<uuid>", "login": "kwojcik", "displayName": "Katarzyna Wójcik" }

// 409 from PATCH /groups/{groupId} and the student endpoints of an archived group
{ "title": "Groups.Archived", "status": 409, "detail": "The group is archived: its name and students can no longer be changed." }
```

Game checks that a group is the caller's by calling `GET /api/core/groups/{groupId}` with the caller's token: `200`
means it is, `401`/`403`/`404` that it is not. The same response carries `archivedAt`, so game can tell an archived
group from an active one.

### Student profile, student groups and group roster

A student's nickname is the only name other students ever see (rankings, FR-21, NFR-03). It is `null` until the student
sets it and is never replaced by a name or login. Next to it the student may show an avatar chosen from a ready-made
set (see below).

| Endpoint | Who | Request | Responses |
|---|---|---|---|
| `GET /api/core/me/profile` | student | — | `200 StudentProfile` |
| `PUT /api/core/me/profile` | student | `{ "nickname" }` | `200 StudentProfile` with the nickname as stored (trimmed); `400` invalid nickname (`errors.Nickname`); `409 Profile.NicknameTaken` another account has it in any letter case |
| `PUT /api/core/me/avatar` | student | `{ "avatar": "fox" }`, or `null` (or no field) to remove it | `200 StudentProfile`; `400` not one of the keys below (`errors.Avatar`) |
| `GET /api/core/me/groups` | student | — | `200 MyGroup[]`: the groups the caller is a member of, archived ones too (`archivedAt` set), in Polish alphabetical order like the teacher's list; `[]` when none |
| `GET /api/core/groups/{groupId}/roster` | the group's teacher or a student in it | — | `200 RosterEntry[]`: current members only; `404 Groups.NotFound` missing or deleted group, another teacher's group, a group the student is not in, or an id that is not a UUID |

Other roles get `403` (admins too, also for the roster), `401` without a token. `GET`/`PUT /me/profile` and
`PUT /me/avatar` also answer `401 Auth.SessionUserNotFound` when the account was deleted after login.

**Avatars.** A ready-made set, never an uploaded picture: the vision document wants the nickname and avatar to keep
students anonymous to each other, and photos would be personal data (NFR-03). Core stores and checks only the key; the
frontend draws one picture per key. Keys, exactly as written:

`fox`, `owl`, `hedgehog`, `cat`, `wolf`, `raven`, `dragon`, `phoenix`, `comet`, `star`, `moon`, `planet`, `spark`,
`aurora`, `wave`, `galaxy`

Adding an avatar means a picture in the frontend and its key in `Avatars.Keys` in core. The avatar and the nickname are
saved independently: changing one never undoes a change of the other made at the same moment.

**Nickname rules.** Trimmed and composed to Unicode NFC first, then 3–24 characters: letters (with their combining
marks) and digits of any script, spaces, `_`, `-` and `.`; it starts and ends with a letter or digit. Unique across the
whole system ignoring letter case (`Cichy Lis` blocks `cichy lis` and `CICHY LIS`, `ВОЛК` blocks `волк`), but not
ignoring accents (`Kret` and `Krét` are different). A deleted account keeps its nickname, because it is restored on
re-import. Only students set one; saving one's own nickname again, or with other letter case, is allowed.

```json
// StudentProfile
{ "nickname": "Cichy Lis", "avatar": "fox" }   // null until set

// MyGroup: archivedAt is null while the group is active
{ "id": "<uuid>", "name": "Algorytmy – grupa 1", "teacherName": "Jan Kowalski", "joinedAt": "2026-11-18T10:15:00+00:00", "archivedAt": null, "banner": null }

// RosterEntry: by nickname in Polish alphabetical order, students without one last; no names or logins
{ "studentId": "<uuid>", "nickname": "Cichy Lis", "avatar": "fox" }

// 400 from PUT /me/profile
{ "title": "Validation Failed", "status": 400, "errors": { "Nickname": ["Nickname must have 3 to 24 characters: …"] } }

// 400 from PUT /me/avatar
{ "title": "Validation Failed", "status": 400, "errors": { "Avatar": ["Avatar must be null or one of: fox, owl, …"] } }
```

Game checks that a student or teacher belongs to a group by calling `GET /api/core/groups/{groupId}/roster` with the
caller's token: `200` means they do (a student finds their own id, the token's `sub`, in the list), `401`/`403`/`404`
that they do not. The same list gives the nicknames and avatars for rankings.

### Course

The group **is** the course (SCRUM-42). Its teacher (the owner) reads and changes it; a student in the group (a member)
only reads it. The frontend's types are in `frontend/src/api/course.ts`. All paths start with
`/api/core/groups/{groupId}/course`.

| Endpoint | Who | Request | Success |
|---|---|---|---|
| `GET ""` | owner, member | — | `200 Course` |
| `PUT ""` | owner | `{ about, code, startsOn, endsOn, breaks }` | `200 Course` |
| `POST /sections` | owner | `{ title, summary? }` | `201 CourseSection` (added at the end) |
| `PATCH /sections/{sectionId}` | owner | `{ title?, summary? }` | `200 CourseSection` |
| `DELETE /sections/{sectionId}` | owner | — | `204`, together with its activities |
| `PUT /sections/order` | owner | `{ sectionIds }` | `200 CourseSection[]` in the new order |
| `POST /sections/{sectionId}/activities` | owner | JSON `{ kind, title, summary?, hidden?, body?, url?, startsAt?, endsAt?, place?, dueAt?, maxPoints?, lateAllowed? }`, or multipart `kind=file`, `file`, `title`, `summary?`, `hidden?` | `201 CourseActivity` (added at the end of the section) |
| `PATCH /activities/{activityId}` | owner | any of the JSON fields above and `sectionId` | `200 CourseActivity` |
| `PUT /activities/{activityId}/file` | owner | multipart `file` | `200 CourseActivity` with the new file |
| `GET /activities/{activityId}/file` | owner, member | — | `200`, the file as an attachment under its uploaded name |
| `PUT /sections/{sectionId}/activities/order` | owner | `{ activityIds }` | `200 CourseActivity[]` in the new order |
| `DELETE /activities/{activityId}` | owner | — | `204` |
| `POST /announcements` | owner | `{ title, body }` | `201 CourseAnnouncement` |
| `PATCH /announcements/{announcementId}` | owner | `{ title?, body? }` | `200 CourseAnnouncement` |
| `DELETE /announcements/{announcementId}` | owner | — | `204` |
| `PUT /banner` | owner | multipart `file`, `focusX?`, `focusY?` | `200 { url, focusX, focusY }` |
| `PATCH /banner` | owner | `{ focusX, focusY }` | `200 { url, focusX, focusY }`; `404 Courses.BannerNotFound` without a banner |
| `DELETE /banner` | owner | — | `204`, also when there is none |
| `GET /api/core/media/banners/{name}` | anyone, no token | — | `200` the image (`banner.url`) |

**Access (NFR-02).** `401` without a token; `403` for an admin, and for a student on an endpoint that changes the
course; `404 Groups.NotFound` when the caller is neither the group's teacher nor a student in it (another teacher's
group too); `404 Courses.SectionNotFound` / `Courses.ActivityNotFound` / `Courses.AnnouncementNotFound` for an id that
is missing or belongs to another course. An archived group (SCRUM-68) is still read, but every change answers
`409 Groups.Archived`, and `canEdit` is false.

**Rules.**

- A course nobody filled in is empty (`about` and `code` are `""`, no term, no sections); reading it writes nothing.
- `PUT ""` sends every field. Text is trimmed: `about` ≤ 4000, `code` ≤ 40. The term is both dates (`YYYY-MM-DD`) or
  none, and does not end before it starts (`errors.Term`). At most 10 breaks, each inside the term, not ending before it
  starts, with a label of ≤ 60 characters; they need the term and are stored by their first day (`errors.Breaks`).
- Sections: title 1–120, summary ≤ 1000. Activities: title 1–160, summary ≤ 1000. The `kind` is `page`, `link`,
  `meeting`, `assignment`, `quiz` (JSON) or `file` (multipart) and never changes. Only the fields of the kind are stored, the others are
  ignored and come back as `null`:
  - `page`: `body` ≤ 20 000 characters (plain text);
  - `link`: `url` required, an `http://` or `https://` address of ≤ 2000 characters;
  - `meeting`: `startsAt` required, `endsAt` optional and not before the start, `place` ≤ 200, optional `url` (the
    online room);
  - `file`: `file` is `{ name, size, contentType }` of the uploaded file;
  - `assignment` (SCRUM-44): `body` the instructions (≤ 20 000), `dueAt` required, `maxPoints` a whole number 1–1000,
    `lateAllowed` (`false` when left out). See [Course assignments](#course-assignments);
  - `quiz` (SCRUM-46): nothing here. Its settings and questions are saved through its own endpoints and shown as
    `quiz`, `dueAt` (the closing time) and `maxPoints` (the sum of the questions). See
    [Course quizzes](#course-quizzes).
- `PATCH` changes only the properties sent. For a meeting, `"url": null` removes the room and `"endsAt": null` the end;
  a new end is checked against the stored start. A link's address, a meeting's start and an assignment's `dueAt`,
  `maxPoints` and `lateAllowed` cannot be removed (`400`); `maxPoints` cannot go below a grade already given
  (`errors.MaxPoints`).
  `sectionId` moves the activity to the end of that section of the same course.
- The order endpoints take **every** id of the course (sections) or of the section (activities) exactly once; anything
  else is `400` with `errors.SectionIds` / `errors.ActivityIds`, and nothing changes.
- Hidden activities are sent only to the owner. Announcements come newest first with the author's name.
- Validation errors use the field names as keys (`errors.Title`, `errors.Url`, `errors.EndsAt` …).
- **Files.** PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ODT/ODS/ODP, TXT, CSV, ZIP, PNG, JPG/JPEG or WebP, 1 byte to 20 MB,
  a name of ≤ 255 characters. The type is decided by the extension **and the first bytes** (an HTML page named `.pdf`
  is refused), never by the type the browser sends; problems are `400` with `errors.File`. A request over 21 MB is
  `413` from nginx. Downloads are always attachments (`Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`); a
  hidden file is `404` for students. Replacing or deleting a file activity, or deleting its section, removes the
  stored file.
- **Banner.** A PNG, JPEG or WebP image (by its content) of ≤ 2 MB, else `errors.File`; `focusX`/`focusY` are 0–1
  (form text with a dot, `0.5` when left out), else `errors.FocusX`/`errors.FocusY`. The image is public under a
  random name that changes with every upload (an `<img>` sends no token), cached for a year; replacing or removing
  the banner removes the old image.

```json
// Course
{
  "groupId": "<uuid>", "name": "Algorytmy", "teacherName": "Jan Kowalski",
  "about": "Kurs algorytmów", "code": "ALG-1", "startsOn": "2026-10-01", "endsOn": "2027-01-31",
  "breaks": [{ "startsOn": "2026-12-22", "endsOn": "2027-01-06", "label": "Ferie świąteczne" }],
  "banner": { "url": "/api/core/media/banners/3f2a…c1.webp", "focusX": 0.5, "focusY": 0.3 },
  "sections": [{ "id": "<uuid>", "title": "Tydzień 1", "summary": "", "activities": [CourseActivity] }],
  "announcements": [{ "id": "<uuid>", "title": "Witamy", "body": "…", "authorName": "Jan Kowalski",
                      "createdAt": "…", "updatedAt": "…" }],
  "canEdit": true
}

// CourseActivity (a meeting)
{
  "id": "<uuid>", "sectionId": "<uuid>", "kind": "meeting", "title": "Konsultacje", "summary": "", "hidden": false,
  "body": null, "url": "https://meet.example/room", "startsAt": "2026-12-16T10:00:00+00:00", "endsAt": null,
  "place": "Sala 101", "file": null, "dueAt": null, "maxPoints": null, "lateAllowed": null, "quiz": null,
  "myResult": null, "submissionCounts": null, "createdAt": "…", "updatedAt": "…"
}

// CourseActivity (a file): GET …/activities/{id}/file downloads it
{
  "id": "<uuid>", "sectionId": "<uuid>", "kind": "file", "title": "Sylabus", "summary": "", "hidden": false,
  "body": null, "url": null, "startsAt": null, "endsAt": null, "place": null,
  "file": { "name": "Sylabus 2026.pdf", "size": 182044, "contentType": "application/pdf" },
  "dueAt": null, "maxPoints": null, "lateAllowed": null, "quiz": null, "myResult": null, "submissionCounts": null,
  "createdAt": "…", "updatedAt": "…"
}

// CourseActivity (an assignment) as the student sees it; the teacher gets "myResult": null and
// "submissionCounts": { "students": 24, "submitted": 18, "graded": 10 }
{
  "id": "<uuid>", "sectionId": "<uuid>", "kind": "assignment", "title": "Historyjki użytkownika", "summary": "",
  "hidden": false, "body": "Napisz pięć historyjek…", "url": null, "startsAt": null, "endsAt": null, "place": null,
  "file": null, "dueAt": "2026-12-18T22:59:00+00:00", "maxPoints": 10, "lateAllowed": false, "quiz": null,
  "myResult": { "status": "graded", "points": 8, "gradedAt": "…" }, "submissionCounts": null,
  "createdAt": "…", "updatedAt": "…"
}

// CourseActivity (a quiz) as the student sees it
{
  "id": "<uuid>", "sectionId": "<uuid>", "kind": "quiz", "title": "Złożoność obliczeniowa", "summary": "",
  "hidden": false, "body": null, "url": null, "startsAt": null, "endsAt": null, "place": null, "file": null,
  "dueAt": "2026-12-18T22:59:00+00:00", "maxPoints": 12.5, "lateAllowed": null,
  "quiz": { "opensAt": null, "timeLimitMinutes": 20, "attemptsAllowed": 2, "grading": "best",
            "reveal": "afterClose", "questionCount": 6 },
  "myResult": { "status": "graded", "points": 9.75, "gradedAt": "…" }, "submissionCounts": null,
  "createdAt": "…", "updatedAt": "…"
}
```

### Course assignments

A student hands in work for an `assignment` activity and the group's teacher grades it (SCRUM-44). The frontend's
types are in `frontend/src/api/assignments.ts`. All paths start with
`/api/core/groups/{groupId}/course/activities/{activityId}`.

| Endpoint | Who | Request | Success |
|---|---|---|---|
| `GET /submission` | member | — | `200 Submission`, the caller's own work (`status: "none"` before the first hand-in) |
| `PUT /submission` | member | multipart `text?`, `files*`, `keepFileIds*` | `200 Submission` |
| `DELETE /submission` | member | — | `204` |
| `GET /submission/files/{fileId}` | member | — | `200`, the caller's own file as an attachment |
| `GET /submissions` | owner | — | `200 SubmissionRow[]`, one row for every student now in the group, by name |
| `GET /submissions/{studentId}/files/{fileId}` | owner | — | `200`, the student's file as an attachment |
| `PUT /submissions/{studentId}/grade` | owner | `{ points, feedback? }` | `200 SubmissionRow` |

**Access (NFR-02).** As for the course: `401` without a token; `404 Groups.NotFound` outside the group;
`404 Courses.ActivityNotFound` for an activity that is missing, of another course, not an assignment, or hidden from
a student. The member endpoints are `403` for teachers and admins, the owner endpoints `403` for students and admins.
A student reaches only their own work. `404 Assignments.StudentNotFound` for a `studentId` not in the group,
`404 Assignments.FileNotFound` for a file that is not part of that work. In an archived group the work is still read,
but handing in, withdrawing and grading answer `409 Groups.Archived`.

**Rules.**

- `PUT /submission` replaces the whole hand-in: the answer `text` (trimmed, ≤ 20 000 characters) and the files, which
  are the stored files whose ids come in `keepFileIds` plus the new `files`, at most 5 together. A file to keep that
  is not part of the work, more than 5 files, or a file that is refused is `400 errors.Files` (each message starts
  with the file's name). Files follow the course rules (types by content, ≤ 20 MB each); a request over 101 MB is `413`
  from nginx. Work with neither text nor a file is `400 errors.Submission`. Dropped files are removed from storage.
- Each hand-in sets `submittedAt`. `status` is `none` (nothing handed in), `submitted`, `late` (handed in after
  `dueAt`) or `graded`; moving the deadline changes `late` and the status with it.
- After `dueAt` an assignment without `lateAllowed` takes no hand-ins or withdrawals: `409 Assignments.Closed`. Graded
  work no longer changes: `409 Assignments.Graded`. `DELETE /submission` with nothing handed in is
  `404 Assignments.SubmissionNotFound`.
- A grade is `points`, a whole number from 0 to the assignment's `maxPoints` (`errors.Points`), and `feedback` of
  ≤ 2000 characters (trimmed). It can be changed, and it can be given without a hand-in (missing work, usually 0).
- Two changes to the same work at once: the second is `409 Assignments.ChangedMeanwhile` and changes nothing.
- **Game points.** A grade above 0 also gives the student that many points in Game, once: a regrade sends only a
  raise over the points already given and never takes points back. `grade.rewardedPoints` is what Game has
  confirmed; when Game does not answer, the grade is still saved and the next save of the grade first repeats the
  unconfirmed reward, then sends the rest. Core calls the [internal Game endpoint](#internal-course-rewards-scrum-103);
  without `GAME_SERVICE_TOKEN` in `.env` nothing is sent and `rewardedPoints` stays `0`.
- `submissionCounts` in the course counts the students now in the group, how many of them handed something in
  (graded or not) and how many are graded. Work of a student who left the group is kept but not listed.
- Deleting an assignment, or its section, deletes the work and its stored files.

```json
// Submission (GET/PUT /submission)
{
  "studentId": "<uuid>", "status": "submitted", "submittedAt": "2026-12-17T20:41:12.123456+00:00", "late": false,
  "text": "Odpowiedź…",
  "files": [{ "id": "<uuid>", "name": "historyjki.pdf", "size": 182044, "contentType": "application/pdf" }],
  "grade": null
}

// SubmissionRow (GET /submissions, PUT …/grade): a Submission with the student's name and login
{
  "studentId": "<uuid>", "studentName": "Katarzyna Wójcik", "studentLogin": "kwojcik", "status": "graded",
  "submittedAt": "…", "late": false, "text": "…", "files": [],
  "grade": { "points": 8, "feedback": "Dobrze.", "gradedAt": "…", "gradedBy": "Jan Kowalski", "rewardedPoints": 8 }
}
```

### Course quizzes

A `quiz` activity is a test that the server grades (SCRUM-46): the group's teacher writes the questions, a student takes
it within its window and attempt limit. The frontend's types are in `frontend/src/api/quizzes.ts`.

Owner endpoints start with `/api/core/groups/{groupId}/course/activities/{activityId}/quiz`:

| Endpoint | Who | Request | Success |
|---|---|---|---|
| `GET ""` | owner | — | `200 QuizSetup`, with the correct answers |
| `PUT ""` | owner | `{ opensAt, closesAt, timeLimitMinutes, attemptsAllowed, grading, reveal, questions? }` | `200 { activity: CourseActivity, quiz: QuizSetup }` |
| `GET /results` | owner | — | `200 QuizResults`, every student now in the group, by name |
| `GET /attempts/{attemptId}` | owner | — | `200 QuizAttemptReview` |

Member endpoints start with `/api/core/me/quizzes/{activityId}`:

| Endpoint | Who | Request | Success |
|---|---|---|---|
| `GET ""` | member | — | `200 MyQuiz`, the caller's own attempts and score |
| `POST /attempts` | member | — | `201 QuizAttemptSheet`, a new attempt; `200` the one already running, with its saved answers |
| `PUT /attempts/{attemptId}/answers` | member | `{ answers }` | `204`, saved without submitting |
| `POST /attempts/{attemptId}/submit` | member | `{ answers }` | `200 MyQuiz`, graded |
| `GET /attempts/{attemptId}` | member | — | `200 QuizAttemptReview`, when the quiz shows the answers |

**Access (NFR-02).** `401` without a token. The owner endpoints are `403` for students and admins,
`404 Groups.NotFound` for another teacher. The member endpoints are `403` for teachers and admins, and
`404 Courses.ActivityNotFound` for a student outside the group. The same `404` is the answer for an activity that is
missing, not a quiz, or hidden from a student. `404 Quiz.AttemptNotFound` for an attempt of another quiz or another
student. In an archived group everything is still read, but saving the quiz and starting, saving or submitting an attempt
answer `409 Groups.Archived`.

**The quiz.**

- `POST /sections/{sectionId}/activities` with `kind: "quiz"` creates an empty quiz that is always open, with one
  attempt. `PUT` then sends all the settings: `opensAt` and `closesAt` (or `null`; it closes after it opens,
  `errors.ClosesAt`), `timeLimitMinutes` 1–300 or `null`, `attemptsAllowed` 1–10, `grading` `best` or `last`, `reveal`
  `immediately`, `afterClose` (needs `closesAt`, else `errors.Reveal`) or `never`. `closesAt` is the activity's `dueAt`;
  `PATCH /activities/{activityId}` ignores `dueAt` and `maxPoints` of a quiz.
- `questions` replaces all the questions, at most 50; without it they stay. A question has a `type` (`single` with
  exactly one correct option, `multiple` with at least one), a `prompt` of 1–2000 characters, `points` from 0.5 to 100 in
  steps of 0.5 and 2–10 `options` with a `text` of 1–300 characters. Errors name the question:
  `errors["Questions[0].Options"]`, `….Correct`, `….Prompt`, `….Points`, `….Type`.
- Once the quiz has an attempt, sending `questions` is `409 Quiz.HasAttempts`; the settings can still change. A new
  time limit or closing time does not move the deadline of an attempt that has already started.

**Taking it.**

- An attempt starts only when the quiz has questions, is open and the student has attempts left, else `409` with
  `Quiz.NoQuestions`, `Quiz.NotOpen`, `Quiz.Closed` or `Quiz.NoAttemptsLeft`. A student has at most one running attempt.
- Its `deadline` is the end of the time limit or `closesAt`, whichever comes first; `null` with neither.
- The sheet has **no correct answers**. They are sent only with a review: to the teacher at any time, to the student
  for their own ended attempt when `reveal` allows it, else `403 Quiz.ReviewNotAvailable`. A running attempt has no
  review: `409 Quiz.AttemptRunning`. The points are always shown.
- `answers` maps a question id to the picked option ids and replaces what was saved before. A missing map, an id that is
  not in the quiz or two options of a `single` question is `400 errors.Answers`.
- An attempt **closes by itself**: 30 seconds after its deadline the server grades the answers saved so far, with
  `submittedAt` = `deadline` and `timedOut: true`. Any read of the quiz does that, and a background job every minute.
  Until then a submit is still taken, also marked `timedOut`. An ended attempt takes nothing more:
  `409 Quiz.AttemptFinished`.

**Grading.** A `single` question gives all its points or 0. A `multiple` one gives
`points × (correct picked − wrong picked) ÷ correct options`, never below 0, rounded to two decimals. `score` is the best
or the last ended attempt (`grading`). In the course, `myResult` is `none` or `graded` with the score as `points`, and
`submissionCounts` counts the students with an ended attempt (`submitted` = `graded`).

**Game points.** The score rounded to whole points (a half up) goes to Game as `Test: {title}`, awarded by `core`. A better
score later sends only the difference, and nothing is taken back. Points that Game has not confirmed are sent again every
minute under the same key, so they cannot count twice. They go through the
[internal Game endpoint](#internal-course-rewards-scrum-103); without `GAME_SERVICE_TOKEN` they wait.

```json
// QuizSetup (GET ""; "quiz" of PUT ""). In PUT the questions and options have no ids; they get new ones.
{
  "activityId": "<uuid>", "opensAt": null, "closesAt": "2026-12-18T22:59:00+00:00", "timeLimitMinutes": 20,
  "attemptsAllowed": 2, "grading": "best", "reveal": "afterClose",
  "questions": [{ "id": "<uuid>", "type": "single", "prompt": "Ile to 2 + 2?", "points": 2,
                  "options": [{ "id": "<uuid>", "text": "3", "correct": false },
                              { "id": "<uuid>", "text": "4", "correct": true }] }],
  "maxPoints": 2, "attemptCount": 0
}

// QuizAttemptSheet (POST /attempts): no "correct" here
{
  "attempt": { "id": "<uuid>", "number": 1, "startedAt": "…", "deadline": "…", "submittedAt": null, "points": null,
               "timedOut": false },
  "questions": [{ "id": "<uuid>", "type": "single", "prompt": "Ile to 2 + 2?", "points": 2,
                  "options": [{ "id": "<uuid>", "text": "3" }, { "id": "<uuid>", "text": "4" }] }],
  "answers": {}
}

// The body of PUT …/answers and POST …/submit
{ "answers": { "<question uuid>": ["<option uuid>"] } }

// MyQuiz (GET "", POST …/submit); "attempts" holds the same objects as "attempt" above
{
  "activityId": "<uuid>", "maxPoints": 2, "score": 2, "attempts": [QuizAttemptSummary],
  "reviewAvailable": false, "reviewFrom": "2026-12-18T22:59:00+00:00"
}

// QuizResults (GET /results)
{
  "maxPoints": 2, "grading": "best",
  "students": [{ "studentId": "<uuid>", "displayName": "Katarzyna Wójcik", "score": 2, "attempts": [QuizAttemptSummary] }]
}

// QuizAttemptReview (GET …/attempts/{attemptId}): the questions of QuizSetup with the answer and its points
{
  "attempt": QuizAttemptSummary, "studentName": "Katarzyna Wójcik", "maxPoints": 2,
  "questions": [{ "id": "<uuid>", "type": "single", "prompt": "Ile to 2 + 2?", "points": 2, "options": ["…"],
                  "selected": ["<option uuid>"], "awarded": 2 }]
}
```

### Course gradebook

Computed on every read from the grades of assignments and the counted attempts of quizzes; nothing is stored for it. Works
for an archived group too.

| Request | Who | Response |
|---|---|---|
| `GET /api/core/groups/{groupId}/course/grades` | the group's teacher | `200 Gradebook` |
| `GET /api/core/groups/{groupId}/course/grades/me` | a student of the group | `200 MyGrades`, only their own |
| `GET /api/core/groups/{groupId}/course/grades/export.csv` | the group's teacher | `200 text/csv` |

Errors: `401`; `403` for an admin and for the other role's endpoint; `404` for a group the caller neither leads nor attends.

```json
// Gradebook; MyGrades is { groupId, sections, entries } with the same sections and entries
{
  "groupId": "<uuid>", "groupName": "Algorytmy",
  "sections": [{ "sectionId": "<uuid>", "title": "Tydzień 1", "items": [
    { "activityId": "<uuid>", "kind": "assignment", "title": "Raport", "maxPoints": 10,
      "dueAt": "2026-12-18T22:59:00+00:00", "hidden": false }] }],
  "students": [{ "studentId": "<uuid>", "displayName": "Katarzyna Wójcik", "login": "kwojcik", "entries": [
    { "activityId": "<uuid>", "status": "graded", "points": 7, "missing": false, "late": false,
      "submittedAt": "2026-12-17T10:00:00+00:00", "gradedAt": "2026-12-19T09:00:00+00:00",
      "gradedBy": "Jan Kowalski", "feedback": "Dobrze.", "attemptId": null }] }]
}
```

- Items are assignments and quizzes with `maxPoints` above 0, in course order; sections without any are left out. A student
  never gets a hidden activity; the teacher gets it with `hidden: true`, and it counts in no total.
- `entries` has one entry per item, in the same order. Students are sorted by name, those who left the group are left out.
- `status` is `none`, `submitted`, `late` or `graded`. `late` is also true for a late hand-in that is graded already.
  `missing`: nothing handed in or graded and `dueAt` has passed (never for a hidden activity).
- A quiz is `graded` once an attempt is submitted: `points`, `submittedAt`, `gradedAt` and `attemptId` are those of the
  attempt that counts (the best, the earliest among equals, or the last); `gradedBy` is null.
- Totals and percentages are left to the client.

The file `<group>-oceny-<YYYY-MM-DD>.csv` (the group's name in ASCII) has the format of the other exports: UTF-8 with BOM,
`;`, CRLF, decimal commas, formulas defused. Columns: `Student; Login`, every visible activity `<title> (max n)`, after each
section `Suma: <section> (max n)`, then `Razem (max n)` and `Procent` (one decimal). A cell holds the points, `do oceny`
(handed in, not graded), `brak` (missing) or nothing.

## Game service

### Admin activity statistics and game events (SCRUM-90)

All three endpoints require an admin JWT (`401` missing/invalid token, `403` another role).
Game reads its own data. Resolve group names through `GET /api/core/admin/groups?ids=…`.

#### `GET /api/game/admin/stats?days=30`

`days` is an integer from 7 to 90 (default 30; `400` with `errors.days` otherwise).
`200` returns the following fields for the SCRUM-91 dashboard:

| Field | Meaning |
|---|---|
| `from`, `to` | Inclusive `YYYY-MM-DD` dates in Europe/Warsaw; `to` is today |
| `days` | One `{ date, rewards, points, revoked, purchases, badges }` per day, oldest first, including days with zeros |
| `totals` | Sums of the five counters over the window |
| `topGroups` | Up to five `{ groupId, rewards, points, purchases }`, sorted by points descending, then rewards + purchases descending, then group ID ascending |

`rewards` counts positive awards on their original day, even if later revoked. `points` sums only
unrevoked awards; it is not a balance. `revoked` counts point revocations on the day of revocation,
including awards from before the window. `purchases` counts purchases, even free ones, and `badges`
counts unrevoked badge awards. A group with a purchase but no awards is eligible for `topGroups`.
The statistics include records created before the event log was introduced.

#### `GET /api/game/admin/events?type=&actor=&from=&to=&page=1&pageSize=50`

`200` returns `{ items, total, page, pageSize }`, newest first. Like Core, `type` accepts one or more
comma-separated types, `actor` is an exact case-insensitive login, and the date range is `[from, to)`
in ISO 8601 (no offset means UTC). All filters are optional. `page` starts at 1, `pageSize` is 1–200.
An out-of-range page returns an empty list with the same total. Invalid filters return `400` with
`errors.Type`, `Actor`, `From`, `To`, `Page` or `PageSize`.

Example item:

```json
{
  "id": "d2111111-1111-4111-8111-111111111111",
  "at": "2026-12-22T10:35:00Z",
  "type": "reward_granted",
  "actorLogin": "nauczyciel",
  "actorName": null,
  "targetType": "group",
  "targetId": "11111111-1111-4111-8111-111111111111",
  "targetLabel": null,
  "details": { "points": 20 }
}
```

| Type | Details |
|---|---|
| `reward_granted` | `{ points }` per recipient; internal awards add `source: "core"` and have `actorLogin: null` |
| `reward_revoked` | `{ points }` (the original positive amount) |
| `badge_awarded`, `badge_revoked` | `{ badgeId }` |
| `bonus_purchased` | `{ bonusId, price }` |
| `bonus_redeemed` | `{ bonusId }` |
| `game_config_changed` | `{ action }`: `rules_updated`, `icon_uploaded`, `icon_removed`, `activity_created`, `activity_updated`, `activity_deleted`, `badge_created`, `badge_updated`, `bonus_created`, `bonus_updated`, `bonus_archived` |

The log starts at deployment. Game records events in the same transaction as the change and does not
repeat them on internal reward retries. The only personal field is the actor's JWT login when available.
Names, recipient IDs, reward reasons, configuration text and source keys are omitted.

#### `GET /api/game/admin/events/export.csv`

Same filters and ordering as the event list, without pagination. Returns `zdarzenia-YYYY-MM-DD.csv`
(`text/csv`, UTF-8 BOM, semicolon, CRLF) with `Data;Rodzaj;Kto;Czego dotyczy;Szczegóły`.
Dates use Europe/Warsaw, the target is the group ID and `Kto` is the login or `core` for internal awards.

### `GET /api/game/auth/me/`

Returns the authenticated user claims used by Game.

Successful response:

```json
{
  "user_id": "123",
  "role": "teacher"
}
```

Responses:

- `200 OK` — valid access token;
- `401 Unauthorized` — missing, malformed, expired, incorrectly signed, or
  otherwise invalid token.

### `GET /api/game/teacher-only/`

Temporary role-protected endpoint used to verify authorization.

Successful response:

```json
{
  "message": "teacher"
}
```

Responses:

- `200 OK` — valid token with `role=teacher`;
- `401 Unauthorized` — no valid access token;
- `403 Forbidden` — authenticated user does not have the teacher role.

### Group game configuration

Game configuration endpoints require a valid teacher JWT. Game verifies that the group exists and belongs to the
teacher through Core; Game stores only the external `group_id`.

#### `GET /api/game/groups/{groupId}/config`

Returns the saved configuration, or the defaults when the group has not been configured yet:

```json
{
  "currencyName": "Punkty",
  "currencyIconUrl": null,
  "currencyPurpose": "Nagradza systematyczną pracę",
  "currencyConsequence": "100 pkt = +0,5 do oceny",
  "ranks": [
    { "name": "Nowicjusz", "threshold": 0, "purpose": "", "consequence": "" },
    {
      "name": "Giermek",
      "threshold": 100,
      "purpose": "Za regularne oddawanie laboratoriów",
      "consequence": "Zwolnienie z jednej kartkówki"
    }
  ],
  "story": null
}
```

The teacher's notes for students (FR-19, shown on the student rules page): `purpose` says why the element exists
and `consequence` what it really gives on the course. The currency has `currencyPurpose` and `currencyConsequence`,
every rank `purpose` and `consequence`. They are optional texts of up to 300 characters, trimmed, and default to
`""`.

#### `PUT /api/game/groups/{groupId}/config`

Accepts the same configuration shape (without `currencyIconUrl`). Currency names are limited to 30 characters, rank names to 40 characters,
and a group can contain at most 20 ranks. Thresholds are unique integers from 0 to 1,000,000. The response is
sorted by threshold.

Omitted notes keep their previous values for the currency and for ranks with unchanged name and threshold.
Use `""` to clear a note. New ranks default to empty notes.

The configuration also returns `story` (FR-09): `{ "name": "Zakon Rycerzy", "description": "…" }` or `null`
when no story has been set. Send this object in the `PUT` request to replace the story, or send `null` to
remove it. Omitting `story` keeps the current value. The name is 1–60 characters and the description is up
to 2000 characters (defaults to `""`); both are trimmed. Students see the same story in `GET …/rules`.

#### `PUT /api/game/groups/{groupId}/config/currency-icon`

Accepts `multipart/form-data` with the `file` field. PNG, GIF and WebP files up to 256 KB are accepted. The response
contains `currencyIconUrl`.

#### `DELETE /api/game/groups/{groupId}/config/currency-icon`

Removes the icon and returns `204 No Content`.

These endpoints return `400` for invalid configuration or files, `401` for an invalid token, `403` for a non-teacher,
`404` for a missing/foreign group and `503` when Core cannot be reached.

### Group student points

These endpoints require a teacher JWT. Core verifies that the teacher owns the group and that the student currently
belongs to it. Use the UUIDs returned by Core for `{groupId}` and `{studentId}`.

| Endpoint | Request | Success |
|---|---|---|
| `POST /api/game/groups/{groupId}/students/{studentId}/rewards` | `{ "points": 20, "reason": "Class participation" }`; `reason` is optional (up to 200 characters) | `201`, the saved reward |
| `GET /api/game/groups/{groupId}/students/{studentId}/rewards` | — | `200`, reward history, newest first (or `[]`) |
| `POST /api/game/groups/{groupId}/students/{studentId}/rewards/{rewardId}/revoke` | `{ "reason": "Przyznane omyłkowo" }` | `200`, the updated reward |
| `GET /api/game/groups/{groupId}/students/{studentId}/progress` | — | `200`, `{ "groupId": "<uuid>", "studentId": "<uuid>", "balance": 100, "rank": { "name": "Giermek", "threshold": 100 } }` |

Each reward contains `id`, `points`, `reason`, `studentId`, `awardedBy` (teacher ID or `"core"` for an automatic
quiz award), `createdAt` (UTC timestamp), `revokedAt` (ISO 8601 timestamp) and `revokeReason` (string).
The last two fields are `null` until revocation, including in the student's `GET …/me` history.
Points must be a positive JSON integer. The reward and balance are saved together; an invalid award changes neither.
Both an individual award and the resulting balance must fit within 2,147,483,647 points.

Balance starts at `0` and is separate for each student and group. The rank is the highest threshold at or below the
current balance using that group's configuration. If no threshold qualifies, `rank` is `null`.

Errors: `400` invalid award or balance limit exceeded, `401` missing or invalid JWT, `403` non-teacher,
`404` missing/foreign group or student not in the group, `503` Core unavailable.

#### Revoking points (FR-16, NFR-04)

The owning teacher must give a reason (1–200 characters after trimming, otherwise `400`).
The original points, reason, creation time and history position are preserved. The balance decreases
by the award amount in the same transaction, so the rank and ranking reflect the new balance.
Retrying an internal award with the same source key and payload does not restore revoked points.

A missing reward or one belonging to a different student or group returns `404`.
Conflicts return `409` with `{ "detail": "...", "code": "..." }` and leave the history and balance unchanged:

- `already_revoked`: this reward was already revoked.
- `purchase`: purchases, including free bonuses, cannot be refunded here.
- `insufficient_balance`: the student's balance would become negative.

### Internal course rewards (SCRUM-103)

`POST /api/game/internal/groups/{groupId}/students/{studentId}/rewards`

Core calls `http://game:8000` directly on the Compose network with `X-Service-Token: <GAME_SERVICE_TOKEN>`.
Set the same secret in both services through `.env`; a missing, incorrect, or unconfigured token gives `401`.
The nginx gateway returns `404` for internal routes. Core validates group membership and computes the positive
point difference before calling Game. Game can record a reward even if the group has no game configuration.

```json
{
  "points": 15,
  "reason": "Zadanie: Algorytmy sortowania",
  "sourceKey": "assignment:123:456:1",
  "awardedBy": "550e8400-e29b-41d4-a716-446655440000"
}
```

- `points` is a positive JSON integer within the standard point limit; `reason` is a string up to 200 characters.
- `sourceKey` is a non-blank string up to 200 characters and is unique across course rewards. Core must retain
  the same key and payload when retrying, and use a new key for each new award.
- `awardedBy` is the teacher's UUID for an assignment or `"core"` for an automatic quiz award.
- `201` returns the saved reward in the usual history format. `200` returns the same reward on retry without
  changing the balance. `409` means the key was reused with a different target or payload.
- `400` means the request is invalid or the award would exceed the balance limit. Such a request does not
  record a reward or consume the key.

Course rewards appear as ordinary point awards in the history, the student's balance, and the history CSV.

### Group badges

These endpoints require a teacher JWT. Core verifies that the teacher owns the group and, for student routes,
that the student belongs to it. Use Core UUIDs for `{groupId}` and `{studentId}`. Badge and award IDs are integers.

#### `POST /api/game/groups/{groupId}/badges`

Creates a badge in the group from the URL. Send a `name` of 1–40 characters after trimming whitespace, an optional
`description` of up to 200 characters (defaults to an empty string), optional `purpose` and `consequence` notes of up to
300 characters each (FR-19, why the badge exists and what it gives on the course; both default to an empty string),
and an optional `icon`: `medal` (default), `star`, or `trophy`.

```json
{
  "name": "Pomocna dłoń",
  "description": "Za pomoc w klasie",
  "purpose": "Docenia pomoc innym",
  "consequence": "+1 do oceny z aktywności",
  "icon": "star"
}
```

Returns `201 Created` with the saved badge:

```json
{
  "id": 1,
  "groupId": "11111111-1111-4111-8111-111111111111",
  "name": "Pomocna dłoń",
  "description": "Za pomoc w klasie",
  "purpose": "Docenia pomoc innym",
  "consequence": "+1 do oceny z aktywności",
  "icon": "star",
  "createdAt": "2026-11-23T19:00:00Z"
}
```

#### `GET /api/game/groups/{groupId}/badges`

Returns `200` with every badge in the group, oldest first (by `createdAt`, then `id`). Each item has the same shape
as the create response above. Returns `[]` when the group has no badges.

#### `PATCH /api/game/groups/{groupId}/badges/{badgeId}`

Updates only the supplied `name`, `description`, `purpose`, `consequence`, or `icon`. Send an empty string to clear a description or note. Returns `200`
with the updated badge. Existing awards refer to the same badge, so its updated details appear in the student list.

#### `POST /api/game/groups/{groupId}/students/{studentId}/badges`

Awards an existing badge from the same group. Send a positive integer `badgeId`:

```json
{ "badgeId": 1 }
```

Returns `201 Created` with the saved award. The student comes from the URL, `awardedBy` is the teacher's JWT `sub`,
and `createdAt` is the server-generated UTC timestamp.

```json
{
  "id": 1,
  "badgeId": 1,
  "badge": {
    "id": 1,
    "groupId": "11111111-1111-4111-8111-111111111111",
    "name": "Pomocna dłoń",
    "description": "Za pomoc w klasie",
    "icon": "star",
    "createdAt": "2026-11-23T19:00:00Z"
  },
  "studentId": "33333333-3333-4333-8333-333333333333",
  "awardedBy": "55555555-5555-4555-8555-555555555555",
  "createdAt": "2026-11-23T19:05:00Z"
}
```

A student can receive a badge without having any points. Awarding a badge does not change the student's balance or rank.
Only one award of a given badge can be active for a student. After revocation, the teacher can award the badge again.

#### `GET /api/game/groups/{groupId}/students/{studentId}/badges`

Returns `200` with the student's active awards in that group, newest first. Each item has the same shape as the
award response above, including the badge details. Returns `[]` when no awards are active.

#### `DELETE /api/game/groups/{groupId}/students/{studentId}/badges/{awardId}`

Revokes the award without deleting its database record. Use the award `id`, not the `badgeId`. Returns `204` even
if the same award was already revoked. It no longer appears in the active list; any later award has a new `id`.

| Status | Meaning |
|---|---|
| `400 Bad Request` | Invalid badge data or invalid `badgeId`. |
| `401 Unauthorized` | Missing or invalid JWT. |
| `403 Forbidden` | The caller is authenticated but is not a teacher. |
| `404 Not Found` | Missing or foreign group, student outside the group, or badge/award not found under the supplied IDs. |
| `409 Conflict` | The student already has this badge active. Only applies to awarding. |
| `503 Service Unavailable` | Core is unavailable. |

### Bonus purchases

Students buy bonuses from the group's offer (see "Group bonus offer", FR-25) and the teacher marks them as done in
class (FR-26). Game checks the group through Core: the teacher must own it, a student must currently belong to it.
The student always comes from the JWT. Purchase IDs are integers.

| Endpoint | Who | Success |
|---|---|---|
| `POST /api/game/groups/{groupId}/bonuses/{bonusId}/purchases` | member student | `201`, the saved purchase |
| `GET /api/game/groups/{groupId}/purchases/me` | member student | `200`, the caller's purchases, newest first (or `[]`) |
| `GET /api/game/groups/{groupId}/purchases` | teacher | `200`, every purchase in the group with `studentId`, newest first |
| `POST /api/game/groups/{groupId}/purchases/{purchaseId}/redeem` | teacher | `200`, the purchase with `redeemedAt` set |

Buying sends no body. In one database transaction it checks the per-student limit and the balance, lowers the
balance by the price and writes a history entry with negative points and the reason `Zakup: <bonus name>` (`0` for a
free bonus), so the balance never goes below zero (NFR-04) and every change of it is in the history. Purchases of
the same student run one after another, so two at once cannot both spend the same points.

```json
{
  "id": 2,
  "bonusId": 2,
  "bonusName": "Joker na spóźnienie",
  "price": 5,
  "purchasedAt": "2026-11-20T09:15:00Z",
  "redeemedAt": null
}
```

The teacher's list adds `studentId`, the Core UUID of the buyer. The bonus name and price are copied at purchase
time, so editing or archiving the bonus later does not change them. Redeeming sets `redeemedAt` to the server time;
redeeming again keeps the first time, and a purchase cannot be un-redeemed.

A purchase that cannot go ahead returns `409` with a code:

```json
{ "detail": "The balance is too low to buy this bonus.", "code": "insufficient_balance" }
```

`insufficient_balance`: the balance is lower than the price; `limit_reached`: the student has used up the bonus's
limit, or the limit is `0` (not for sale). Other errors: `401` missing or invalid JWT, `403` wrong role, `404`
missing/foreign group, a student outside the group, an unknown or archived bonus, or an unknown purchase, `503` Core
unavailable.

### Student state and group ranking

Game reads group membership, nicknames and avatars from Core `GET /api/core/groups/{groupId}/roster`, called with the
caller's token. Core answers only the owning teacher and member students, so a foreign or missing group is `404`
here as well. A student is always identified by the token `sub`, never by an ID in the URL.

#### `GET /api/game/groups/{groupId}/me`

Student only. Returns the calling student's state in a group they belong to:

```json
{
  "groupId": "11111111-1111-4111-8111-111111111111",
  "nickname": "Cichy Lis",
  "avatar": "fox",
  "currencyName": "Złote monety",
  "currencyIconUrl": null,
  "balance": 120,
  "rank": { "name": "Giermek", "threshold": 100 },
  "nextRank": { "name": "Rycerz", "threshold": 300 },
  "badges": [],
  "rewards": []
}
```

- `nickname` comes from Core and is `null` until the student sets one.
- `avatar` is the student's avatar key from Core (see "Avatars" above), or `null` until set. Game passes it
  through without checking it against the key list.
- `balance` is `0` if the student has never been awarded points in the group.
- `rank` is the highest rank reached and `nextRank` the lowest rank not reached yet; either is `null` when there is
  none (no ranks configured, below the first threshold, or already at the top rank).
- `badges` are the active badge awards, newest first, in the shape of
  `GET /api/game/groups/{groupId}/students/{studentId}/badges`.
- `rewards` are the point rewards, newest first, in the shape of
  `GET /api/game/groups/{groupId}/students/{studentId}/rewards`.

#### `GET /api/game/groups/{groupId}/ranking?by=points|badges`

For a member student or the owning teacher. `by` defaults to `points`; any other value returns `400` with
`{"by": [...]}`.

```json
{
  "groupId": "11111111-1111-4111-8111-111111111111",
  "by": "points",
  "currencyName": "Złote monety",
  "currencyIconUrl": null,
  "entries": [
    {
      "position": 1,
      "nickname": "Cichy Lis",
      "avatar": "fox",
      "balance": 320,
      "rank": { "name": "Rycerz", "threshold": 300 },
      "badgeCount": 2,
      "isMe": false
    }
  ]
}
```

- Every current member of the group is an entry, with balance `0` and `badgeCount` `0` if they have no data yet.
  `badgeCount` counts active (not revoked) badge awards in this group.
- Entries are ordered by the chosen criterion (`balance` for `points`, `badgeCount` for `badges`) descending, then by
  the other one descending, then by nickname (case-insensitive, missing nicknames last).
- `position` uses competition ranking on the chosen criterion only: equal values share a position and the next
  position skips (1, 1, 3).
- `isMe` is `true` only on the calling student's entry; it is always `false` for a teacher.
- Entries contain only the nickname and avatar: no student ID, login or name, for any caller. A missing nickname or
  avatar stays `null`.

| Status | Meaning |
|---|---|
| `400 Bad Request` | Unknown `by` value (ranking only). |
| `401 Unauthorized` | Missing or invalid JWT. |
| `403 Forbidden` | `me`: the caller is not a student. Ranking: the caller is neither a student nor a teacher. |
| `404 Not Found` | Missing group, a student outside the group, or a teacher who does not own it. |
| `503 Service Unavailable` | Core is unavailable or returned an unexpected response. |

### Group bonus offer

All routes require a JWT. Only the group's teacher can change the offer. The teacher and students who currently
belong to the group can read it. Admins do not have access. Game checks group access through Core.

| Endpoint | Request | Success |
|---|---|---|
| `GET /api/game/groups/{groupId}/bonuses` | — | `200 Bonus[]`, non-archived offers, oldest first (or `[]`) |
| `POST /api/game/groups/{groupId}/bonuses` | `name`, `price`, optional `description`, `limit`, `purpose` and `consequence` | `201 Bonus` |
| `PATCH /api/game/groups/{groupId}/bonuses/{bonusId}` | Subset of the create fields | `200 Bonus` |
| `DELETE /api/game/groups/{groupId}/bonuses/{bonusId}` | — | `204`; archives the selected bonus (also `204` if already archived) |

Example request: `{ "name": "Dodatkowa próba", "description": "Jedna dodatkowa próba", "price": 0, "limit": 1 }`.
`Bonus` returns the same fields plus numeric `id`, `groupId` (Core UUID) and `createdAt` (UTC timestamp).
Names must be 1–40 characters after trimming; descriptions are at most 200 characters and default to `""`.
Prices are JSON integers from `0` to `2147483647` points. A price of `0` means free.
The optional `purpose` and `consequence` notes are trimmed, default to `""` and are at most 300 characters each.
They are separate from `description` and appear on the group rules page.

The limit applies **per student per bonus**. It is a JSON integer from `0` to `10000`, or `null` (no limit, the default).
`0` stops purchases but keeps the bonus visible. Omitted fields on `PATCH` keep their previous values, so use
`"limit": null` to clear a limit. Lowering a limit only affects future purchases; previous purchases still count
and are not cancelled. `GET` returns the configured limit, not a student's remaining purchases.

An archived bonus no longer appears in the offer, cannot be edited or purchased, and keeps its ID and record
for purchase history. Errors: `400` invalid input, `401` missing or invalid JWT, `403` wrong role,
`404` group or bonus not found under the supplied IDs (including archived bonuses on `PATCH`),
and `503` Core unavailable.

### Typical group activities (FR-13)

The owning teacher can save a default point reward for each typical activity in the group. Activity IDs are
integers. Use a teacher JWT and the group's UUID.

| Endpoint | Request | Success |
|---|---|---|
| `GET /api/game/groups/{groupId}/activities` | — | `200`, activity templates sorted by name (or `[]`) |
| `POST /api/game/groups/{groupId}/activities` | `{ "name": "Zadanie przy tablicy", "points": 10 }` | `201`, `{ "id": 4, "name": "Zadanie przy tablicy", "points": 10 }` |
| `PUT /api/game/groups/{groupId}/activities/{activityId}` | Both `name` and `points` | `200`, the updated template |
| `DELETE /api/game/groups/{groupId}/activities/{activityId}` | — | `204` |
| `POST /api/game/groups/{groupId}/activities/{activityId}/award` | `{ "studentIds": ["<uuid>", "<uuid>"] }` | `201`, reward history items in student request order |

Names are trimmed, 1–60 characters long, and unique per group, ignoring case. A group can have at most
20 templates. Points must be a JSON integer from 1 to 2,147,483,647.

The SCRUM-81 frontend uses `POST /api/game/groups/{groupId}/students/{studentId}/rewards` once per selected
student, sending the template's `points` and its `name` as `reason`. Each student is handled independently.

For a single transaction across the whole selection, clients can instead use the `/award` endpoint above.
It requires a non-empty list of distinct student UUIDs and reads the points and reason from the saved
template. Game verifies that every selected student is in the group before creating the ordinary rewards
and updating all balances. If any student's balance would overflow, nobody in the request receives points.
A successful `POST` creates new rewards. Editing or deleting a template leaves existing rewards in history.

Errors: `400` invalid input, duplicate template name, template limit or balance overflow; `401` missing or invalid
JWT; `403` non-teacher; `404` missing/foreign group, template not in the group, or student outside the group;
`503` Core unavailable.

### Group gamification rules

`GET /api/game/groups/{groupId}/rules` returns the rules for the entire group, not just elements the caller earned.
It is available to the owning teacher and students who currently belong to the group. Game uses Core's roster
to check access. This endpoint does not change any data.

```json
{
  "currency": { "name": "Punkty", "iconUrl": null, "purpose": "Za aktywność", "consequence": "" },
  "ranks": [{ "id": 1, "name": "Giermek", "threshold": 100, "purpose": "", "consequence": "+0,5 do oceny" }],
  "badges": [{ "id": 2, "name": "Pomocna dłoń", "icon": "medal", "description": "", "purpose": "Za pomoc", "consequence": "" }],
  "bonuses": [
    { "id": 3, "name": "Dodatkowa próba", "description": "", "price": 50, "limit": 1, "purpose": "", "consequence": "Jedna poprawa" }
  ],
  "story": { "name": "Zakon Rycerzy", "description": "…" }
}
```

Ranks are sorted by threshold. Badges and non-archived bonuses are sorted oldest first; a bonus with `limit: 0`
is still shown. With no saved configuration, the currency is `Punkty` with no icon and empty notes, and `ranks`
is empty. An empty note is returned as `""`; consequences are explanatory text, not automatic grade changes.
`story` is `null` if the group has no story.

Returns `200`, `401` without a valid JWT, `403` for an admin, `404` for a missing group or a caller outside the
group, and `503` when Core is unavailable.

### Group students CSV export

`GET /api/game/groups/{groupId}/export/students.csv` downloads one row per student in the group,
in points-ranking order. Only the teacher who owns the group can download the file, including for
an archived group. Game uses Core for group ownership, the class list, logins, names and nicknames,
and uses Game data for balances, ranks and active badge counts.

The response is `200 OK` with a `Content-Disposition` attachment named
`<group-slug>-studenci-<YYYY-MM-DD>.csv`, for example `algorytmy-studenci-2026-12-02.csv`.
The default content type is `application/octet-stream` so that Swagger downloads the original bytes with the BOM.
Clients can send `Accept: text/csv` to receive `text/csv; charset=utf-8`. Either way, the file is UTF-8 with a BOM
and uses `;` as the separator:

```csv
Login;Imię i nazwisko;Nick;Saldo;Ranga;Liczba odznak;Miejsce w rankingu
akowalska;Anna Kowalska;Cichy Lis;120;Giermek;2;1
```

Missing nicknames and ranks are empty cells. Students without recorded points have balance `0`
and can still have a rank with threshold `0`. Revoked badges are excluded. Equal balances share
a position (for example `1, 1, 3`). An empty group returns only the header. Text that could be
interpreted as a spreadsheet formula is prefixed with an apostrophe.

Errors are JSON: `401` for a missing or invalid JWT, `403` for a student or administrator,
`404` for a missing or foreign group, and `503` if Core is unavailable or returns unexpected data.

### Group grading CSV export

`GET /api/game/groups/{groupId}/export/grading.csv` downloads the grading benefits of the students
currently in the group. It has the same teacher-only access, error responses and encoding as
`students.csv`, including for archived groups. The attachment is named
`<group-slug>-zaliczenie-<YYYY-MM-DD>.csv`.

```csv
Login;Imię i nazwisko;Rodzaj;Nazwa;Na zaliczeniu;Realizacja bonusu
akowalska;Anna Kowalska;Ranga;Giermek;Zwolnienie z kartkówki;
akowalska;Anna Kowalska;Odznaka;Pomocna dłoń;Jedna aktywność;
akowalska;Anna Kowalska;Bonus;Dodatkowa próba;Jedna poprawa;czeka
```

In Core's group-member order, each student gets one row for their current rank, one for each
active badge and one for each bonus purchase. Badges and purchases are oldest first within their
type. `Na zaliczeniu` is the current consequence from the group's rules and can be empty.
A purchase keeps its original bonus name and is included even if the offer has since been archived.
`Realizacja bonusu` contains `czeka` or the redemption date (`YYYY-MM-DD`, using the application's
time zone). It is empty for ranks and badges. A student without any of these elements has no row;
if there are no rows, the response contains only the header.

### Group history CSV export

`GET /api/game/groups/{groupId}/export/history.csv` downloads the whole reward history of the group:
every point reward, bonus purchase and badge award, oldest first. It has the same teacher-only
access, error responses and encoding as `students.csv`, including for archived groups. The attachment
is named `<group-slug>-historia-<YYYY-MM-DD>.csv`.

```csv
Data;Login;Imię i nazwisko;Rodzaj;Punkty;Powód;Przyznał;Cofnięto
2026-12-01 10:00;akowalska;Anna Kowalska;Punkty;50;Aktywność;Jan Nowak;
2026-12-01 11:00;akowalska;Anna Kowalska;Odznaka;;Pomocna dłoń;Jan Nowak;2026-12-02 09:00
2026-12-02 13:00;akowalska;Anna Kowalska;Zakup;-5;Dodatkowa próba;Anna Kowalska;
```

- `Data` and `Cofnięto` use the application's time zone in the `YYYY-MM-DD HH:MM` format.
- `Rodzaj` is `Punkty`, `Odznaka` or `Zakup`. A purchase has the negative price in `Punkty` and the bonus
  name it was bought under in `Powód`; a badge has an empty `Punkty` and its name in `Powód`.
- Revoked badges and point rewards stay in the file with their revocation time in `Cofnięto` (FR-16).
  Skip these rows when summing points. `Powód` retains the original award reason.
- `Przyznał` is the downloading teacher's name (the `name` claim of the token) for their own rewards and
  the student's name for a purchase. It is empty for an account Core no longer lists in the group.
- Entries of students who left the group stay in the file with an empty login and name.
- A group without any history returns only the header. Text that could be read as a spreadsheet formula
  is prefixed with an apostrophe.

## Local API documentation

After starting Docker Compose, open:

```text
http://localhost:8080/api/game/docs/
```

The machine-readable OpenAPI document is available at:

```text
http://localhost:8080/api/game/schema/
```

## Current scope

Core issues the tokens (login, refresh, logout, `/me`), imports accounts and lets the admin grant or take away the
teacher role, lists, deletes and restores accounts for the admin, keeps the admin's event log, system message and Kokpit counts, keeps the teachers' groups (renaming and archiving them too), each group's course (details, banner, sections,
activities with uploaded files, announcements, assignments with hand-ins and grades, quizzes graded by the server, the gradebook) and the students' nicknames and avatars, and lists a student's groups and a group's roster;
Game verifies the same tokens.
Both use the same `JWT_SECRET` (Core: `Jwt__Secret`), issuer `questclass-core`, audience `questclass` and
`HS256` — checked end to end: a token from Core is accepted by `GET /api/game/auth/me/` with the same user id
and role.
