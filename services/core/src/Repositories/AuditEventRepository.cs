using Microsoft.EntityFrameworkCore;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Common.Persistence.SoftDelete;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public sealed class AuditEventRepository : IAuditEventRepository
    {
        private readonly CoreDbContext _dbContext;

        public AuditEventRepository(CoreDbContext dbContext)
        {
            _dbContext = dbContext;
        }

        public async Task AddAsync(AuditEvent auditEvent, CancellationToken cancellationToken = default)
        {
            _dbContext.AuditEvents.Add(auditEvent);

            await _dbContext.SaveChangesAsync(cancellationToken);
        }

        public async Task<AuditEventPage> SearchAsync(
            AuditEventFilter filter,
            int page,
            int pageSize,
            CancellationToken cancellationToken = default)
        {
            var query = Query(filter);
            var total = await query.CountAsync(cancellationToken);
            var skip = (long)(page - 1) * pageSize;

            if (skip >= total)
            {
                return new AuditEventPage([], total);
            }

            var rows = await query
                .Skip((int)skip)
                .Take(pageSize)
                .ToListAsync(cancellationToken);

            return new AuditEventPage(rows.Select(ToEntry).ToList(), total);
        }

        public async Task<IReadOnlyList<AuditEventEntry>> ListAsync(
            AuditEventFilter filter,
            CancellationToken cancellationToken = default)
        {
            var rows = await Query(filter).ToListAsync(cancellationToken);

            return rows.Select(ToEntry).ToList();
        }

        private IQueryable<Row> Query(AuditEventFilter filter)
        {
            var events = _dbContext.AuditEvents.AsNoTracking();

            if (filter.Types is { Count: > 0 } types)
            {
                var typeArray = types.ToArray();
                events = events.Where(auditEvent => typeArray.Contains(auditEvent.Type));
            }

            if (filter.From is { } from)
            {
                events = events.Where(auditEvent => auditEvent.At >= from);
            }

            if (filter.To is { } to)
            {
                events = events.Where(auditEvent => auditEvent.At < to);
            }

            // What a deleted account did stays in the log under its name.
            var joined =
                from auditEvent in events
                join user in _dbContext.Users.IgnoreQueryFilters([QueryFilters.SoftDelete])
                    on auditEvent.ActorId equals user.Id into actors
                from actor in actors.DefaultIfEmpty()
                select new { auditEvent, actor };

            if (filter.ActorLogin is { } actorLogin)
            {
                joined = joined.Where(row => row.actor != null && row.actor.Login == actorLogin);
            }

            // The id breaks ties between entries of the same microsecond, so pages never overlap or skip an entry.
            return joined
                .OrderByDescending(row => row.auditEvent.At)
                .ThenByDescending(row => row.auditEvent.Id)
                .Select(row => new Row(
                    row.auditEvent,
                    row.actor == null ? null : row.actor.Login,
                    row.actor == null ? null : row.actor.FirstName,
                    row.actor == null ? null : row.actor.LastName));
        }

        private static AuditEventEntry ToEntry(Row row)
        {
            var actor = row.ActorLogin is null
                ? null
                : new AuditActor(row.ActorLogin, $"{row.ActorFirstName} {row.ActorLastName}".Trim());

            return new AuditEventEntry(row.Event, actor);
        }

        private sealed record Row(AuditEvent Event, string? ActorLogin, string? ActorFirstName, string? ActorLastName);
    }
}
