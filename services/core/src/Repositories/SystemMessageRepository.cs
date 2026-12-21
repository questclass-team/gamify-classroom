using Microsoft.EntityFrameworkCore;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Persistence.SoftDelete;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class SystemMessageRepository : ISystemMessageRepository
    {
        private readonly CoreDbContext _dbContext;

        public SystemMessageRepository(CoreDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task<SystemMessageEntry?> GetActiveAsync(
            DateTimeOffset now,
            CancellationToken cancellationToken = default)
        {
            // The name of an administrator whose account was deleted later still signs the message.
            var row = await (
                    from message in _dbContext.SystemMessages
                    join author in _dbContext.Users on message.UpdatedById equals author.Id
                    where message.ExpiresAt > now
                    select new { message, author.FirstName, author.LastName })
                .IgnoreQueryFilters([QueryFilters.SoftDelete])
                .AsNoTracking()
                .SingleOrDefaultAsync(cancellationToken);

            return row is null
                ? null
                : new SystemMessageEntry(row.message, $"{row.FirstName} {row.LastName}".Trim());
        }

        public Task PublishAsync(
            SystemMessage message,
            AuditEvent auditEvent,
            CancellationToken cancellationToken = default)
        {
            return _dbContext.InTransactionAsync(
                async token =>
                {
                    // An upsert: the single row is created the first time and replaced after that, also when two
                    // administrators publish at the same moment (a read-then-insert could hit the primary key).
                    await _dbContext.Database.ExecuteSqlAsync(
                        $"""
                        INSERT INTO core.system_messages (id, text, level, expires_at, updated_at, updated_by_id)
                        VALUES ({message.Id}, {message.Text}, {message.Level}, {message.ExpiresAt}, {message.UpdatedAt}, {message.UpdatedById})
                        ON CONFLICT (id) DO UPDATE SET
                            text = EXCLUDED.text,
                            level = EXCLUDED.level,
                            expires_at = EXCLUDED.expires_at,
                            updated_at = EXCLUDED.updated_at,
                            updated_by_id = EXCLUDED.updated_by_id
                        """,
                        token);

                    _dbContext.AuditEvents.Add(auditEvent);
                    await _dbContext.SaveChangesAsync(token);

                    return true;
                },
                cancellationToken);
        }

        public Task<bool> RemoveAsync(AuditEvent auditEvent, CancellationToken cancellationToken = default)
        {
            return _dbContext.InTransactionAsync(
                async token =>
                {
                    var removed = await _dbContext.SystemMessages.ExecuteDeleteAsync(token);

                    if (removed == 0)
                    {
                        return false;
                    }

                    _dbContext.AuditEvents.Add(auditEvent);
                    await _dbContext.SaveChangesAsync(token);

                    return true;
                },
                cancellationToken);
        }
    }
}
