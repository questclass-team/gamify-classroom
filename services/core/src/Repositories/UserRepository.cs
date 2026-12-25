using Microsoft.EntityFrameworkCore;
using Npgsql;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Persistence.Configurations;
using QuestClass.Core.Common.Persistence.SoftDelete;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class UserRepository : IUserRepository
    {
        private const string LikeEscape = "\\";

        private readonly CoreDbContext _dbContext;

        public UserRepository(CoreDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
        {
            return _dbContext.Users
                .SingleOrDefaultAsync(user => user.Id == id, cancellationToken);
        }

        public Task<User?> GetByLoginAsync(string login, CancellationToken cancellationToken = default)
        {
            var normalizedLogin = User.NormalizeLogin(login);

            return _dbContext.Users
                .SingleOrDefaultAsync(user => user.Login == normalizedLogin, cancellationToken);
        }

        public async Task<IReadOnlyList<User>> SearchStudentsAsync(
            string query,
            int limit,
            CancellationToken cancellationToken = default)
        {
            // % and _ typed by the user are matched literally, not as wildcards.
            var pattern = $"%{EscapeLikePattern(SearchText.Fold(query.Trim()))}%";

            return await _dbContext.Users
                .AsNoTracking()
                .Where(user => user.Role == Role.Student)
                .Where(user => EF.Functions.Like(EF.Property<string>(user, SearchText.PropertyName), pattern, LikeEscape))
                .OrderBy(user => EF.Functions.Collate(user.FirstName, Collations.Polish))
                .ThenBy(user => EF.Functions.Collate(user.LastName, Collations.Polish))
                .ThenBy(user => user.Login)
                .Take(limit)
                .ToListAsync(cancellationToken);
        }

        public async Task<UserPage> SearchForAdminAsync(
            AdminUserFilter filter,
            int page,
            int pageSize,
            CancellationToken cancellationToken = default)
        {
            // The soft delete filter is switched off: the list shows active or deleted accounts, never both.
            var users = _dbContext.Users
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AsNoTracking()
                .Where(user => user.IsDeleted == filter.Deleted);

            if (!string.IsNullOrWhiteSpace(filter.Query))
            {
                // % and _ typed by the administrator are matched literally, not as wildcards.
                var pattern = $"%{EscapeLikePattern(SearchText.Fold(filter.Query.Trim()))}%";
                users = users.Where(user =>
                    EF.Functions.Like(EF.Property<string>(user, SearchText.PropertyName), pattern, LikeEscape));
            }

            if (filter.Role is { } role)
            {
                users = users.Where(user => user.Role == role);
            }

            if (filter.LastLoginBefore is { } before)
            {
                users = users.Where(user => user.LastLoginAt != null && user.LastLoginAt < before);
            }

            if (filter.NeverLoggedIn)
            {
                users = users.Where(user => user.LastLoginAt == null);
            }

            var total = await users.CountAsync(cancellationToken);
            var skip = (long)(page - 1) * pageSize;

            if (skip >= total)
            {
                return new UserPage([], total);
            }

            var items = await users
                .OrderBy(user => EF.Functions.Collate(user.LastName, Collations.Polish))
                .ThenBy(user => EF.Functions.Collate(user.FirstName, Collations.Polish))
                .ThenBy(user => user.Login)
                .Skip((int)skip)
                .Take(pageSize)
                .ToListAsync(cancellationToken);

            return new UserPage(items, total);
        }

        public Task<User?> GetByLoginIncludingDeletedAsync(string login, CancellationToken cancellationToken = default)
        {
            var normalizedLogin = User.NormalizeLogin(login);

            return _dbContext.Users
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AsNoTracking()
                .SingleOrDefaultAsync(user => user.Login == normalizedLogin, cancellationToken);
        }

        public Task<bool> TrySoftDeleteAsync(
            Guid userId,
            DateTimeOffset deletedAt,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.InTransactionAsync(
                async token =>
                {
                    // The same two columns SoftDeleteInterceptor writes, but only on an account that is not deleted
                    // yet (the soft delete filter): two administrators deleting it at once log it once.
                    var deleted = await _dbContext.Users
                        .Where(user => user.Id == userId)
                        .ExecuteUpdateAsync(
                            setters => setters
                                .SetProperty(user => user.IsDeleted, true)
                                .SetProperty(user => user.DeletedAt, deletedAt),
                            token);

                    if (deleted == 0)
                    {
                        return false;
                    }

                    // Its sessions end: no refresh token of the account works any more.
                    await _dbContext.RefreshTokens
                        .Where(refreshToken => refreshToken.UserId == userId && refreshToken.RevokedAt == null)
                        .ExecuteUpdateAsync(
                            setters => setters
                                .SetProperty(refreshToken => refreshToken.RevokedAt, deletedAt)
                                .SetProperty(refreshToken => refreshToken.RevokedReason, RefreshTokenRevocation.UserUnavailable),
                            token);

                    _dbContext.AuditEvents.Add(auditEvent);
                    await _dbContext.SaveChangesAsync(token);

                    return true;
                },
                cancellationToken);
        }

        public Task<bool> TryRestoreAsync(
            Guid userId,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.InTransactionAsync(
                async token =>
                {
                    var restored = await _dbContext.Users
                        .IgnoreQueryFilters([QueryFilters.SoftDelete])
                        .Where(user => user.Id == userId && user.IsDeleted)
                        .ExecuteUpdateAsync(
                            setters => setters
                                .SetProperty(user => user.IsDeleted, false)
                                .SetProperty(user => user.DeletedAt, (DateTimeOffset?)null),
                            token);

                    if (restored == 0)
                    {
                        return false;
                    }

                    _dbContext.AuditEvents.Add(auditEvent);
                    await _dbContext.SaveChangesAsync(token);

                    return true;
                },
                cancellationToken);
        }

        public Task<bool> ExistsIncludingDeletedAsync(string login, CancellationToken cancellationToken = default)
        {
            var normalizedLogin = User.NormalizeLogin(login);

            return _dbContext.Users
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AnyAsync(user => user.Login == normalizedLogin, cancellationToken);
        }

        public async Task<IReadOnlyDictionary<string, User>> GetByLoginsIncludingDeletedAsync(
            IReadOnlyCollection<string> logins,
            CancellationToken cancellationToken = default)
        {
            var normalizedLogins = logins.Select(User.NormalizeLogin).Distinct().ToList();

            var users = await _dbContext.Users
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .Where(user => normalizedLogins.Contains(user.Login))
                .ToListAsync(cancellationToken);

            return users.ToDictionary(user => user.Login);
        }

        public async Task SaveImportAsync(
            IReadOnlyCollection<User> newUsers,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default)
        {
            // One SaveChanges is one transaction: the whole file is imported and logged, or nothing.
            _dbContext.Users.AddRange(newUsers);
            _dbContext.AuditEvents.Add(auditEvent);

            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task AddAsync(User user, CancellationToken cancellationToken = default)
        {
            _dbContext.Users.Add(user);

            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task UpdateAsync(User user, CancellationToken cancellationToken = default)
        {
            _dbContext.Users.Update(user);

            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task<bool> TrySetNicknameAsync(User user, string nickname, CancellationToken cancellationToken = default)
        {
            // Tracked, the change is detected per property: only the nickname is written, so a concurrent change of
            // another column (the avatar) is not overwritten with the value read before it.
            if (_dbContext.Entry(user).State == EntityState.Detached)
            {
                _dbContext.Users.Attach(user);
            }

            var previousNickname = user.Nickname;
            user.Nickname = nickname;

            try
            {
                await _dbContext.SaveChangesAsync(cancellationToken);
                return true;
            }
            catch (DbUpdateException exception)
                when (exception.InnerException is PostgresException
                {
                    SqlState: PostgresErrorCodes.UniqueViolation,
                    ConstraintName: UserConfiguration.NicknameIndexName
                })
            {
                // The case-insensitive unique index is the only check, so two requests racing for one nickname
                // cannot both win.
                user.Nickname = previousNickname;
                _dbContext.Entry(user).State = EntityState.Unchanged;
                return false;
            }
        }

        public Task SetAvatarAsync(Guid userId, string? avatar, CancellationToken cancellationToken = default)
        {
            // One column only, so a concurrent nickname change is not overwritten. The soft delete filter applies:
            // a deleted account is not changed.
            return _dbContext.Users
                .Where(user => user.Id == userId)
                .ExecuteUpdateAsync(setters => setters.SetProperty(user => user.Avatar, avatar), cancellationToken);
        }

        public Task SetRoleAsync(
            Guid userId,
            Role role,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.InTransactionAsync(
                async token =>
                {
                    // One column only, like the avatar; the soft delete filter keeps deleted accounts unchanged.
                    var updated = await _dbContext.Users
                        .Where(user => user.Id == userId)
                        .ExecuteUpdateAsync(setters => setters.SetProperty(user => user.Role, role), token);

                    if (updated == 0)
                    {
                        return false;
                    }

                    _dbContext.AuditEvents.Add(auditEvent);
                    await _dbContext.SaveChangesAsync(token);

                    return true;
                },
                cancellationToken);
        }

        public async Task<AccountCounts> CountAccountsAsync(
            DateTimeOffset lastWeek,
            DateTimeOffset lastMonth,
            CancellationToken cancellationToken = default)
        {
            // One query and one pass over the table: every number is a filtered count of the same rows.
            var counts = await _dbContext.Users
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .GroupBy(user => 1)
                .Select(users => new AccountCounts(
                    users.Count(user => !user.IsDeleted && user.Role == Role.Admin),
                    users.Count(user => !user.IsDeleted && user.Role == Role.Teacher),
                    users.Count(user => !user.IsDeleted && user.Role == Role.Student),
                    users.Count(user => user.IsDeleted),
                    users.Count(user => !user.IsDeleted && user.LastLoginAt == null),
                    users.Count(user => !user.IsDeleted && user.LastLoginAt >= lastWeek),
                    users.Count(user => !user.IsDeleted && user.LastLoginAt >= lastMonth)))
                .SingleOrDefaultAsync(cancellationToken);

            return counts ?? new AccountCounts(0, 0, 0, 0, 0, 0, 0);
        }

        public async Task DeleteAsync(User user, CancellationToken cancellationToken = default)
        {
            // Remove + SaveChanges goes through SoftDeleteInterceptor; ExecuteDelete would bypass it.
            _dbContext.Users.Remove(user);

            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        private static string EscapeLikePattern(string value)
        {
            return value
                .Replace(LikeEscape, LikeEscape + LikeEscape)
                .Replace("%", LikeEscape + "%")
                .Replace("_", LikeEscape + "_");
        }
    }
}
