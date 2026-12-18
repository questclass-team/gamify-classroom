import type {
  AvatarKey,
  Badge,
  CurrentUser,
  GroupActivity,
  GroupGameConfig,
  GroupStory,
} from '../api/types'

export interface MockGroup {
  id: string
  name: string
  teacherId: string
  members: { studentId: string; addedAt: string }[]
  createdAt: string
  /** Set once by POST /groups/{id}/archive; the group is read-only from then on. */
  archivedAt: string | null
}

/** Fake LDAP password accepted for every mock account. */
export const MOCK_PASSWORD = 'haslo'

/** Imported accounts (core database). */
export const mockUsers: CurrentUser[] = [
  { id: 'u-admin', login: 'admin', displayName: 'Anna Administratorka', role: 'admin' },
  { id: 'u-teacher', login: 'nauczyciel', displayName: 'Jan Kowalski', role: 'teacher' },
  { id: 'u-teacher2', login: 'mwisniewski', displayName: 'Marek Wiśniewski', role: 'teacher' },
  { id: 'u-student', login: 'student', displayName: 'Ewa Nowak', role: 'student' },
  { id: 'u-student2', login: 'pzielinski', displayName: 'Piotr Zieliński', role: 'student' },
  { id: 'u-student3', login: 'kwojcik', displayName: 'Katarzyna Wójcik', role: 'student' },
  {
    id: 'u-student4',
    login: 'alewandowska',
    displayName: 'Aleksandra Lewandowska',
    role: 'student',
  },
  { id: 'u-student5', login: 'tkaminski', displayName: 'Tomasz Kamiński', role: 'student' },
  { id: 'u-student6', login: 'zdabrowska', displayName: 'Zofia Dąbrowska', role: 'student' },
  { id: 'u-student7', login: 'mszymanski', displayName: 'Michał Szymański', role: 'student' },
  { id: 'u-student8', login: 'jwozniak', displayName: 'Julia Woźniak', role: 'student' },
  // In no group and with no groups: the admin can promote and demote them (Role page).
  { id: 'u-student9', login: 'bgorska', displayName: 'Barbara Górska', role: 'student' },
  { id: 'u-teacher3', login: 'rmazur', displayName: 'Robert Mazur', role: 'teacher' },
  // Earlier imports in no group: enough accounts for the admin's list to page (25 per page).
  ...(
    [
      ['akaczmarek', 'Adam', 'Kaczmarek'],
      ['mpiotrowska', 'Magdalena', 'Piotrowska'],
      ['kgrabowski', 'Krzysztof', 'Grabowski'],
      ['nzajac', 'Natalia', 'Zając'],
      ['pkrol', 'Paweł', 'Król'],
      ['owieczorek', 'Oliwia', 'Wieczorek'],
      ['jjablonski', 'Jakub', 'Jabłoński'],
      ['awrobel', 'Agnieszka', 'Wróbel'],
      ['dnowakowski', 'Dawid', 'Nowakowski'],
      ['hmajewska', 'Hanna', 'Majewska'],
      ['solszewski', 'Szymon', 'Olszewski'],
      ['lstepien', 'Lena', 'Stępień'],
      ['fmalinowski', 'Filip', 'Malinowski'],
      ['wjaworska', 'Weronika', 'Jaworska'],
      ['mdudek', 'Mateusz', 'Dudek'],
      ['inowak', 'Igor', 'Nowak'],
      ['ecwiklinska', 'Emilia', 'Ćwiklińska'],
      ['kslowik', 'Kacper', 'Słowik'],
      ['zlis', 'Zuzanna', 'Lis'],
      ['bsobczak', 'Bartosz', 'Sobczak'],
      ['aostrowska', 'Amelia', 'Ostrowska'],
      ['ltomaszewski', 'Łukasz', 'Tomaszewski'],
    ] as const
  ).map(([login, first, last]): CurrentUser => ({
    id: `u-${login}`,
    login,
    displayName: `${first} ${last}`,
    role: 'student',
  })),
]

/**
 * Student nicknames (Core `User.Nickname`): unique ignoring letter case, null until set. `student`
 * starts without one, so the ranking prompt and the nickname dialog can be tried at once.
 */
export const mockNicknames = new Map<string, string | null>([
  ['u-student', null],
  ['u-student2', 'Cichy Lis'],
  ['u-student3', 'Nocna Sowa'],
  ['u-student4', 'Kwantowy Kot'],
  ['u-student5', null],
  ['u-student6', 'Zielony Smok'],
  ['u-student7', 'Bystry Bóbr'],
  ['u-student8', 'Mała Mi'],
])

/**
 * Student avatars (Core `User.Avatar`): one of AVATAR_KEYS, null until chosen. `student` starts
 * without one (initials in the header, the neutral mark in the ranking), and so do a few others.
 */
export const mockAvatars = new Map<string, AvatarKey | null>([
  ['u-student', null],
  ['u-student2', 'fox'],
  ['u-student3', 'owl'],
  ['u-student4', 'cat'],
  ['u-student5', null],
  ['u-student6', 'dragon'],
  ['u-student7', null],
  ['u-student8', 'comet'],
])

/** Valid in LDAP but never imported: login must be rejected with 403. */
export const mockLdapOnlyLogins = ['nowy']

/** Groups of `nauczyciel` (g-4 archived) plus one of another teacher, which `nauczyciel` must never see. */
export const mockGroups: MockGroup[] = [
  {
    id: 'g-1',
    name: 'Inżynieria oprogramowania – grupa 1',
    teacherId: 'u-teacher',
    members: [
      { studentId: 'u-student', addedAt: '2026-10-06T08:05:00Z' },
      { studentId: 'u-student2', addedAt: '2026-10-06T08:06:00Z' },
      { studentId: 'u-student3', addedAt: '2026-10-06T08:07:00Z' },
      { studentId: 'u-student4', addedAt: '2026-10-06T08:08:00Z' },
      { studentId: 'u-student5', addedAt: '2026-10-06T08:09:00Z' },
      { studentId: 'u-student6', addedAt: '2026-10-06T08:10:00Z' },
      { studentId: 'u-student8', addedAt: '2026-10-13T09:30:00Z' },
    ],
    createdAt: '2026-10-06T08:00:00Z',
    archivedAt: null,
  },
  {
    id: 'g-2',
    name: 'Programowanie obiektowe – lab 3',
    teacherId: 'u-teacher',
    members: [{ studentId: 'u-student3', addedAt: '2026-10-08T10:35:00Z' }],
    createdAt: '2026-10-08T10:30:00Z',
    archivedAt: null,
  },
  {
    id: 'g-3',
    name: 'Bazy danych – grupa 2',
    teacherId: 'u-teacher2',
    members: [
      { studentId: 'u-student', addedAt: '2026-10-07T12:10:00Z' },
      { studentId: 'u-student5', addedAt: '2026-10-07T12:11:00Z' },
      { studentId: 'u-student7', addedAt: '2026-10-07T12:12:00Z' },
    ],
    createdAt: '2026-10-07T12:00:00Z',
    archivedAt: null,
  },
  {
    id: 'g-4',
    name: 'Algorytmy i struktury danych – lato 2026',
    teacherId: 'u-teacher',
    members: [
      { studentId: 'u-student', addedAt: '2026-02-23T08:05:00Z' },
      { studentId: 'u-student2', addedAt: '2026-02-23T08:06:00Z' },
      { studentId: 'u-student4', addedAt: '2026-02-23T08:07:00Z' },
    ],
    createdAt: '2026-02-23T08:00:00Z',
    archivedAt: '2026-07-03T14:00:00Z',
  },
]

/** A teacher's own pixel-art icon (custom upload demo), drawn in the Blask palette: nothing yellow. */
const COIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" shape-rendering="crispEdges"><path fill="#1d29d6" d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z"/><path fill="#8e9bff" d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z"/><path fill="#fbfaff" d="M2 2h1v2h-1z"/><path fill="#6c3bf4" d="M4 2h1v4h-1z"/></svg>'

/** Game service data per group id: only g-1 was configured, other groups get the defaults. */
export const mockGameConfigs = new Map<string, GroupGameConfig>([
  [
    'g-1',
    {
      currencyName: 'Złote monety',
      currencyIconUrl: `data:image/svg+xml,${encodeURIComponent(COIN_SVG)}`,
      currencyPurpose: 'Nagradza systematyczną pracę na laboratoriach i aktywność na zajęciach.',
      currencyConsequence:
        'Same monety nie zmieniają oceny. Liczy się ranga, którą dzięki nim zdobywasz, i bonusy, które za nie kupisz.',
      ranks: [
        {
          name: 'Nowicjusz',
          threshold: 0,
          purpose: 'Start: każdy zaczyna od tej rangi.',
          consequence: 'Brak wpływu na ocenę.',
        },
        {
          name: 'Giermek',
          threshold: 100,
          purpose: 'Pokazuje, że regularnie oddajesz laboratoria.',
          consequence: '',
        },
        {
          name: 'Rycerz',
          threshold: 300,
          purpose: 'Za pracę przez cały semestr, nie tylko przed terminem.',
          consequence: '+0,5 do oceny końcowej z laboratorium, jeśli zaliczysz kolokwium.',
        },
      ],
    },
  ],
])

/** The groups' stories (fabuła, SCRUM-79), set by the teacher with the game configuration. */
export const mockStories = new Map<string, GroupStory>([
  [
    'g-1',
    {
      name: 'Zakon Rycerzy Czystego Kodu',
      description:
        'Każda drużyna projektowa to oddział zakonu, który przez semestr wznosi własną twierdzę – produkt budowany od pierwszej historyjki użytkownika po działające demo.\n\n' +
        'Za laboratoria, przeglądy sprintów i pomoc innym oddziałom zdobywasz złote monety. Z monetami rośnie Twoja ranga: od Nowicjusza przez Giermka do Rycerza, a odznaki pokazują, w czym jesteś najlepszy.\n\n' +
        'Na koniec semestru prowadzący przelicza rangi i odznaki na bonusy na zaliczeniu – szczegóły przy każdej randze i odznace.',
    },
  ],
])

/** Typical activities with a default reward per group (FR-13, SCRUM-79), sorted by name. */
export const mockActivities = new Map<string, GroupActivity[]>([
  [
    'g-1',
    [
      { id: 1, name: 'Aktywność na zajęciach', points: 5 },
      { id: 2, name: 'Pomoc innej drużynie', points: 15 },
      { id: 3, name: 'Przegląd kodu', points: 20 },
      { id: 4, name: 'Zadanie przy tablicy', points: 10 },
    ],
  ],
])

export const DEFAULT_GAME_CONFIG: GroupGameConfig = {
  currencyName: 'Punkty',
  currencyIconUrl: null,
  currencyPurpose: '',
  currencyConsequence: '',
  ranks: [],
}

/**
 * Point reward in the game service; the balance is the sum of a student's rewards per group that
 * the teacher has not taken back (SCRUM-80: a revoked reward stays, with its date and reason).
 */
export interface MockReward {
  id: number
  groupId: string
  studentId: string
  points: number
  reason: string
  awardedBy: string
  createdAt: string
  revokedAt: string | null
  revokeReason: string | null
}

export interface MockBadgeAward {
  id: number
  groupId: string
  badgeId: number
  studentId: string
  awardedBy: string
  createdAt: string
  /** Revoked awards stay stored, like in the game service, but are never listed. */
  revokedAt: string | null
}

function reward(
  id: number,
  studentId: string,
  points: number,
  reason: string,
  createdAt: string,
  revoked: { at: string; reason: string } | null = null,
): MockReward {
  return {
    id,
    groupId: 'g-1',
    studentId,
    points,
    reason,
    awardedBy: 'u-teacher',
    createdAt,
    revokedAt: revoked?.at ?? null,
    revokeReason: revoked?.reason ?? null,
  }
}

/** Rewards from the last weeks of the semester: mostly g-1, a few in g-3 (another teacher). */
export const mockRewards: MockReward[] = [
  reward(1, 'u-student', 40, 'Aktywność na zajęciach', '2026-10-13T09:40:00Z'),
  reward(2, 'u-student2', 30, 'Aktywność na zajęciach', '2026-10-13T09:41:00Z'),
  reward(3, 'u-student4', 70, 'Najlepsza analiza wymagań w grupie', '2026-10-13T09:45:00Z'),
  reward(4, 'u-student', 60, 'Laboratorium 3: diagram przypadków użycia', '2026-10-27T10:05:00Z'),
  reward(5, 'u-student2', 80, 'Laboratorium 3: diagram przypadków użycia', '2026-10-27T10:06:00Z'),
  reward(6, 'u-student3', 50, 'Laboratorium 3: diagram przypadków użycia', '2026-10-27T10:07:00Z'),
  reward(7, 'u-student4', 45, 'Laboratorium 3: diagram przypadków użycia', '2026-10-27T10:08:00Z'),
  reward(8, 'u-student2', 120, 'Projekt, etap 1: specyfikacja', '2026-11-10T11:20:00Z'),
  reward(9, 'u-student6', 100, 'Projekt, etap 1: specyfikacja', '2026-11-10T11:21:00Z'),
  reward(10, 'u-student8', 15, 'Poprawka laboratorium 3', '2026-11-12T08:15:00Z'),
  reward(11, 'u-student', 25, 'Prezentacja przeglądu sprintu', '2026-11-17T12:30:00Z'),
  reward(12, 'u-student6', 180, 'Najlepsza prezentacja przeglądu sprintu', '2026-11-17T12:31:00Z'),
  reward(13, 'u-student2', 90, 'Przegląd kodu dla innej drużyny', '2026-11-19T14:10:00Z'),
  // Given by mistake and taken back the next morning: shows in Kronika, not in the balance.
  reward(20, 'u-student', 30, 'Aktywność na zajęciach', '2026-11-20T10:15:00Z', {
    at: '2026-11-21T08:40:00Z',
    reason: 'Przyznane omyłkowo – punkty należały się innej osobie z drużyny.',
  }),
  ...[
    { id: 14, studentId: 'u-student7', points: 12, reason: 'Kolokwium z SQL', at: '2026-11-04' },
    { id: 15, studentId: 'u-student', points: 8, reason: 'Zapytania z JOIN', at: '2026-11-04' },
    {
      id: 16,
      studentId: 'u-student',
      points: 5,
      reason: 'Aktywność na zajęciach',
      at: '2026-11-18',
    },
  ].map(({ id, studentId, points, reason, at }) => ({
    id,
    groupId: 'g-3',
    studentId,
    points,
    reason,
    awardedBy: 'u-teacher2',
    createdAt: `${at}T13:20:00Z`,
    revokedAt: null,
    revokeReason: null,
  })),
  // The archived g-4 keeps its history: still readable, nothing new can be added in the UI.
  ...[
    {
      id: 17,
      studentId: 'u-student',
      points: 60,
      reason: 'Kolokwium: drzewa BST',
      at: '2026-04-14',
    },
    {
      id: 18,
      studentId: 'u-student2',
      points: 45,
      reason: 'Kolokwium: drzewa BST',
      at: '2026-04-14',
    },
    {
      id: 19,
      studentId: 'u-student',
      points: 30,
      reason: 'Projekt: kopiec binarny',
      at: '2026-06-02',
    },
  ].map(({ id, studentId, points, reason, at }) => ({
    id,
    groupId: 'g-4',
    studentId,
    points,
    reason,
    awardedBy: 'u-teacher',
    createdAt: `${at}T10:00:00Z`,
    revokedAt: null,
    revokeReason: null,
  })),
]

/** Badge catalog of the game service (all groups). */
export const mockBadges: Badge[] = [
  {
    id: 1,
    groupId: 'g-1',
    name: 'Pomocna dłoń',
    description: 'Za pomoc innym w czasie zajęć',
    purpose: 'Docenia pomoc innym, bo w projekcie zespołowym liczy się cała drużyna.',
    consequence: 'Prowadzący bierze ją pod uwagę przy ocenie z aktywności.',
    icon: 'star',
    createdAt: '2026-10-13T09:00:00Z',
  },
  {
    id: 2,
    groupId: 'g-1',
    name: 'Czysty przegląd',
    description: 'Za kod przyjęty w przeglądzie bez żadnych poprawek',
    purpose: 'Zachęca do starannego kodu jeszcze przed przeglądem.',
    consequence: '',
    icon: 'medal',
    createdAt: '2026-10-20T10:00:00Z',
  },
  {
    id: 3,
    groupId: 'g-1',
    name: 'Mistrz testów',
    description: 'Za projekt pokryty testami w ponad 80%',
    icon: 'trophy',
    createdAt: '2026-11-03T10:00:00Z',
  },
]

function badgeAward(
  id: number,
  badgeId: number,
  studentId: string,
  createdAt: string,
  revokedAt: string | null = null,
): MockBadgeAward {
  return { id, groupId: 'g-1', badgeId, studentId, awardedBy: 'u-teacher', createdAt, revokedAt }
}

export const mockBadgeAwards: MockBadgeAward[] = [
  badgeAward(1, 1, 'u-student', '2026-10-20T10:30:00Z'),
  badgeAward(2, 2, 'u-student2', '2026-10-21T08:10:00Z'),
  // Given by mistake and revoked a minute later: stored, never listed.
  badgeAward(3, 2, 'u-student8', '2026-10-21T08:11:00Z', '2026-10-21T08:12:00Z'),
  badgeAward(4, 1, 'u-student6', '2026-11-05T09:00:00Z'),
  badgeAward(5, 3, 'u-student2', '2026-11-12T13:00:00Z'),
]

// ---- bonus shop (SCRUM-56 offer, SCRUM-57 purchases as proposed) ----

/** A bonus of the game service; archived ones stay stored but are never offered. */
export interface MockBonus {
  id: number
  groupId: string
  name: string
  description: string
  price: number
  limit: number | null
  createdAt: string
  archivedAt: string | null
}

function bonus(
  id: number,
  groupId: string,
  name: string,
  description: string,
  price: number,
  limit: number | null,
  createdAt: string,
  archivedAt: string | null = null,
): MockBonus {
  return { id, groupId, name, description, price, limit, createdAt, archivedAt }
}

/**
 * The offer of g-1 has a free bonus, one with limit 1, one too expensive for `student`, one with
 * limit 0 and an archived one; g-3 has a short offer of its own.
 */
export const mockBonuses: MockBonus[] = [
  bonus(
    1,
    'g-1',
    'Pytanie pomocnicze na kolokwium',
    'Prowadzący podpowie, od czego zacząć jedno zadanie.',
    0,
    2,
    '2026-11-03T10:00:00Z',
  ),
  bonus(
    2,
    'g-1',
    'Joker na spóźnienie',
    'Jedno spóźnienie na zajęcia bez wpisu do listy.',
    5,
    null,
    '2026-11-03T10:01:00Z',
  ),
  bonus(
    3,
    'g-1',
    'Pierwszy wybór tematu projektu',
    'Wybierasz temat projektu przed resztą grupy.',
    15,
    1,
    '2026-11-03T10:02:00Z',
  ),
  bonus(
    4,
    'g-1',
    'Tydzień więcej na sprawozdanie',
    'Oddajesz jedno sprawozdanie z laboratorium tydzień po terminie.',
    40,
    2,
    '2026-11-03T10:03:00Z',
  ),
  bonus(
    5,
    'g-1',
    'Zwolnienie z kartkówki',
    'Jedna kartkówka bez pisania, z oceną z poprzedniej.',
    300,
    null,
    '2026-11-03T10:04:00Z',
  ),
  bonus(
    6,
    'g-1',
    'Ocena celująca z aktywności',
    'Prowadzący otworzy sprzedaż pod koniec semestru.',
    500,
    0,
    '2026-11-03T10:05:00Z',
  ),
  bonus(7, 'g-1', 'Stary bonus', '', 10, null, '2026-10-10T10:00:00Z', '2026-11-03T09:00:00Z'),
  bonus(
    8,
    'g-3',
    'Dodatkowa próba zadania SQL',
    'Jeszcze jedno podejście do zadania z kolokwium.',
    10,
    1,
    '2026-11-05T12:00:00Z',
  ),
  bonus(9, 'g-3', 'Konsultacja projektu poza dyżurem', '', 0, null, '2026-11-05T12:01:00Z'),
  bonus(
    10,
    'g-4',
    'Dodatkowy termin projektu',
    'Tydzień więcej na oddanie projektu.',
    40,
    1,
    '2026-03-02T10:00:00Z',
  ),
]

export interface MockPurchase {
  id: number
  groupId: string
  studentId: string
  bonusId: number
  bonusName: string
  price: number
  purchasedAt: string
  redeemedAt: string | null
}

/** `student` in g-1: a free bonus already redeemed and a paid one waiting for the teacher. */
export const mockPurchases: MockPurchase[] = [
  {
    id: 1,
    groupId: 'g-1',
    studentId: 'u-student',
    bonusId: 1,
    bonusName: 'Pytanie pomocnicze na kolokwium',
    price: 0,
    purchasedAt: '2026-11-12T08:20:00Z',
    redeemedAt: '2026-11-17T12:35:00Z',
  },
  {
    id: 2,
    groupId: 'g-1',
    studentId: 'u-student',
    bonusId: 2,
    bonusName: 'Joker na spóźnienie',
    price: 5,
    purchasedAt: '2026-11-20T09:15:00Z',
    redeemedAt: null,
  },
  // Two more for the teacher's list of purchases (SCRUM-58): one waiting, one redeemed.
  {
    id: 3,
    groupId: 'g-1',
    studentId: 'u-student2',
    bonusId: 3,
    bonusName: 'Pierwszy wybór tematu projektu',
    price: 15,
    purchasedAt: '2026-11-21T18:40:00Z',
    redeemedAt: null,
  },
  {
    id: 4,
    groupId: 'g-1',
    studentId: 'u-student6',
    bonusId: 4,
    bonusName: 'Tydzień więcej na sprawozdanie',
    price: 40,
    purchasedAt: '2026-11-18T11:05:00Z',
    redeemedAt: '2026-11-19T10:30:00Z',
  },
  {
    id: 5,
    groupId: 'g-4',
    studentId: 'u-student',
    bonusId: 10,
    bonusName: 'Dodatkowy termin projektu',
    price: 40,
    purchasedAt: '2026-05-20T09:00:00Z',
    redeemedAt: '2026-06-02T10:05:00Z',
  },
]

// Each purchase writes a history entry with the negative price (0 for a free bonus), numbered
// after the rewards above.
const firstPurchaseRewardId = Math.max(...mockRewards.map((item) => item.id)) + 1
mockRewards.push(
  ...mockPurchases.map((purchase, index): MockReward => ({
    id: firstPurchaseRewardId + index,
    groupId: purchase.groupId,
    studentId: purchase.studentId,
    points: -purchase.price,
    reason: `Zakup: ${purchase.bonusName}`,
    awardedBy: purchase.studentId,
    createdAt: purchase.purchasedAt,
    revokedAt: null,
    revokeReason: null,
  })),
)
