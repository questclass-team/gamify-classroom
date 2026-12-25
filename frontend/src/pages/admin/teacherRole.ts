import type { GrantableRole, UserAccount } from '../../api/admin'
import { ApiError } from '../../api/client'
import { apiErrorMessage } from '../../api/errorMessage'
import type { Role } from '../../api/types'
import { plural } from '../../format'

/** What a faculty LDAP login can contain once lower-cased; the same rule as Core's User.IsValidLogin. */
export const LOGIN_PATTERN = /^[a-z0-9._-]{1,64}$/

/** Core finds the account by login in any letter case; the admin may paste it with spaces around. */
export function normalizeLogin(raw: string): string {
  return raw.trim().toLowerCase()
}

/** Polish error for the login field, or null when it can be sent. */
export function loginError(raw: string): string | null {
  const login = normalizeLogin(raw)
  if (login === '') return 'Wpisz login konta.'
  if (!LOGIN_PATTERN.test(login)) {
    return 'Login może zawierać tylko litery, cyfry, kropkę, podkreślnik i myślnik (do 64 znaków).'
  }
  return null
}

/** "prowadzącego" / "studenta": the role in the genitive, as in "rola prowadzącego". */
export const ROLE_GENITIVE: Record<Role, string> = {
  admin: 'administratora',
  teacher: 'prowadzącego',
  student: 'studenta',
}

/** The confirmation of a role change for one account; the Role and Konta pages share it. */
export const ROLE_CONFIRM: Record<
  GrantableRole,
  { title: string; confirmLabel: string; busyLabel: string; body: (login: string) => string }
> = {
  teacher: {
    title: 'Nadać rolę prowadzącego?',
    confirmLabel: 'Nadaj rolę',
    busyLabel: 'Nadawanie…',
    body: (login) =>
      `Konto „${login}” będzie mogło tworzyć własne grupy i nimi zarządzać. Student, który należy do aktywnej grupy, nie dostanie tej roli.`,
  },
  student: {
    title: 'Odebrać rolę prowadzącego?',
    confirmLabel: 'Odbierz rolę',
    busyLabel: 'Odbieranie…',
    body: (login) =>
      `Konto „${login}” stanie się kontem studenta i straci dostęp do panelu prowadzącego. Prowadzący z aktywnymi grupami zachowa rolę, dopóki ich nie zarchiwizuje.`,
  },
}

/** The number of active groups Core gives in `detail` of the two 409s, or null when there is none. */
export function activeGroupCount(detail: string | undefined): number | null {
  const match = detail?.match(/\d+/)
  return match ? Number(match[0]) : null
}

/** Polish, user-facing message for a failed PUT /admin/users/{login}/role. */
export function roleChangeErrorMessage(error: unknown, login: string): string {
  if (error instanceof ApiError) {
    const code = error.problem?.title
    const count = activeGroupCount(error.problem?.detail)
    if (error.status === 404) {
      return `Nie ma konta o loginie „${login}”. Sprawdź login albo najpierw zaimportuj konto.`
    }
    if (error.status === 409) {
      if (code === 'Users.AdminRoleLocked') {
        return `Konto „${login}” należy do administratora. Roli administratora nie można zmienić.`
      }
      if (code === 'Users.TeacherHasActiveGroups') {
        const groups =
          count === null
            ? 'aktywne grupy'
            : `${count} ${plural(count, 'aktywną grupę', 'aktywne grupy', 'aktywnych grup')}`
        return `Prowadzący „${login}” ma jeszcze ${groups}. Zanim odbierzesz mu rolę, musi je zarchiwizować.`
      }
      if (code === 'Users.StudentInActiveGroups') {
        const groups =
          count === null
            ? 'aktywnych grup'
            : `${count} ${plural(count, 'aktywnej grupy', 'aktywnych grup', 'aktywnych grup')}`
        return `Student „${login}” należy jeszcze do ${groups}. Zanim nadasz mu rolę prowadzącego, usuń go z tych grup albo poczekaj, aż zostaną zarchiwizowane.`
      }
      return 'Tej zmiany roli nie można teraz wykonać.'
    }
  }
  return apiErrorMessage(error, {
    400: 'Można nadać tylko rolę prowadzącego albo studenta.',
    403: 'Zmiana roli jest dostępna wyłącznie dla administratora.',
  })
}

/**
 * The outcome of a 200. Core answers the same when the account already had the role, so "already"
 * is said only when the page saw that role in an earlier answer (`knownRole`).
 */
export function roleChangedMessage(
  account: UserAccount,
  requested: GrantableRole,
  knownRole: Role | undefined,
): string {
  const who = `${account.displayName} (${account.login})`
  if (knownRole === requested)
    return `${who} już ma rolę ${ROLE_GENITIVE[requested]}. Nic się nie zmieniło.`
  return `${who} ma teraz rolę ${ROLE_GENITIVE[account.role]}.`
}
