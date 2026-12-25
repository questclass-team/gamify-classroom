using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public interface IUserRepository
    {
        /// <summary>Returns the account, or null when it does not exist or is soft-deleted.</summary>
        Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);

        /// <summary>Returns the account by login in any letter case, or null when it does not exist or is soft-deleted.</summary>
        Task<User?> GetByLoginAsync(string login, CancellationToken cancellationToken = default);

        /// <summary>
        /// Student accounts whose login or "First Last" contains <paramref name="query"/>, ignoring letter case and
        /// Polish diacritics, in Polish alphabetical order of their names; at most <paramref name="limit"/>.
        /// </summary>
        Task<IReadOnlyList<User>> SearchStudentsAsync(string query, int limit, CancellationToken cancellationToken = default);

        /// <summary>
        /// The accounts the administrator's list shows: <paramref name="filter"/> picks them, they come in Polish
        /// alphabetical order of last name, first name and login, one page at a time, with the number of all that match.
        /// </summary>
        Task<UserPage> SearchForAdminAsync(
            AdminUserFilter filter,
            int page,
            int pageSize,
            CancellationToken cancellationToken = default);

        /// <summary>Returns the account by login in any letter case, a soft-deleted one too; not tracked.</summary>
        Task<User?> GetByLoginIncludingDeletedAsync(string login, CancellationToken cancellationToken = default);

        /// <summary>
        /// Soft-deletes the account, ends its sessions (its refresh tokens are revoked) and records
        /// <paramref name="auditEvent"/>, in one transaction. False, with nothing changed, when it already was deleted.
        /// </summary>
        Task<bool> TrySoftDeleteAsync(
            Guid userId,
            DateTimeOffset deletedAt,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Brings a soft-deleted account back and records <paramref name="auditEvent"/>, in one transaction. False,
        /// with nothing changed, when it was not deleted.
        /// </summary>
        Task<bool> TryRestoreAsync(Guid userId, AuditEvent auditEvent, CancellationToken cancellationToken = default);

        /// <summary>True when the login was ever used, including soft-deleted accounts.</summary>
        Task<bool> ExistsIncludingDeletedAsync(string login, CancellationToken cancellationToken = default);

        /// <summary>
        /// Accounts with any of these (normalized) logins, soft-deleted ones included, keyed by login. They are
        /// tracked: changes to them are saved by <see cref="SaveImportAsync"/>.
        /// </summary>
        Task<IReadOnlyDictionary<string, User>> GetByLoginsIncludingDeletedAsync(
            IReadOnlyCollection<string> logins,
            CancellationToken cancellationToken = default);

        /// <summary>
        /// Adds the new accounts, saves changes to tracked ones (restored accounts) and records the import in the event
        /// log, in a single transaction.
        /// </summary>
        Task SaveImportAsync(
            IReadOnlyCollection<User> newUsers,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default);

        Task AddAsync(User user, CancellationToken cancellationToken = default);

        Task UpdateAsync(User user, CancellationToken cancellationToken = default);

        /// <summary>
        /// Sets the nickname of the (tracked) account and saves it; false when another account, deleted ones included,
        /// already has it in any letter case (also when a concurrent request took it a moment earlier). On false the
        /// account is left unchanged.
        /// </summary>
        Task<bool> TrySetNicknameAsync(User user, string nickname, CancellationToken cancellationToken = default);

        /// <summary>
        /// Sets only the avatar column of the account (null removes the avatar); other columns, such as a nickname
        /// changed at the same moment, are not touched.
        /// </summary>
        Task SetAvatarAsync(Guid userId, string? avatar, CancellationToken cancellationToken = default);

        /// <summary>
        /// Sets the role of an existing account and records <paramref name="auditEvent"/>, in one transaction; only the
        /// role column is written. A deleted account is not changed, and then nothing is recorded.
        /// </summary>
        Task SetRoleAsync(Guid userId, Role role, AuditEvent auditEvent, CancellationToken cancellationToken = default);

        /// <summary>
        /// How many accounts there are of each role, deleted ones apart, and how many of those not deleted never signed
        /// in or last signed in at or after <paramref name="lastWeek"/> and <paramref name="lastMonth"/>.
        /// </summary>
        Task<AccountCounts> CountAccountsAsync(
            DateTimeOffset lastWeek,
            DateTimeOffset lastMonth,
            CancellationToken cancellationToken = default);

        /// <summary>Soft-deletes the account: the row stays, it only disappears from queries.</summary>
        Task DeleteAsync(User user, CancellationToken cancellationToken = default);
    }

    /// <summary>
    /// Which accounts the administrator's list shows; null means any. <paramref name="Query"/> is part of the login or
    /// of "First Last"; <paramref name="LastLoginBefore"/> keeps accounts that last signed in before it (never signed
    /// in ones left out); <paramref name="Deleted"/> lists deleted accounts instead of active ones.
    /// </summary>
    public sealed record AdminUserFilter(
        string? Query = null,
        Role? Role = null,
        DateTimeOffset? LastLoginBefore = null,
        bool NeverLoggedIn = false,
        bool Deleted = false);

    public sealed record UserPage(IReadOnlyList<User> Items, int Total);

    /// <summary>Accounts by role (not deleted), deleted ones, and sign-ins of those not deleted.</summary>
    public sealed record AccountCounts(
        int Admins,
        int Teachers,
        int Students,
        int Deleted,
        int NeverLoggedIn,
        int ActiveSinceLastWeek,
        int ActiveSinceLastMonth);
}
