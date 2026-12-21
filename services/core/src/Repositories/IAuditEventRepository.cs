using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    /// <summary>
    /// Reads the event log and saves the entries that have nothing else to be saved with. An entry that belongs to a
    /// change (a new role, an import, an archived group) is saved by that change's repository in the same transaction,
    /// so the log never shows a change that did not happen, nor misses one that did.
    /// </summary>
    public interface IAuditEventRepository
    {
        /// <summary>Saves one entry on its own (a failed login changes nothing else).</summary>
        Task AddAsync(AuditEvent auditEvent, CancellationToken cancellationToken = default);

        /// <summary>
        /// One page of the entries that match, newest first, and the number of all that match. A page past the end is
        /// empty.
        /// </summary>
        Task<AuditEventPage> SearchAsync(
            AuditEventFilter filter,
            int page,
            int pageSize,
            CancellationToken cancellationToken = default);

        /// <summary>Every entry that matches, newest first.</summary>
        Task<IReadOnlyList<AuditEventEntry>> ListAsync(
            AuditEventFilter filter,
            CancellationToken cancellationToken = default);
    }

    /// <summary>
    /// Which entries to read; null means any. <paramref name="ActorLogin"/> is a normalized login; the time range is
    /// [<paramref name="From"/>, <paramref name="To"/>).
    /// </summary>
    public sealed record AuditEventFilter(
        IReadOnlyList<string>? Types = null,
        string? ActorLogin = null,
        DateTimeOffset? From = null,
        DateTimeOffset? To = null);

    /// <summary>An entry with the actor's account as it is now (deleted accounts included); null for no actor.</summary>
    public sealed record AuditEventEntry(AuditEvent Event, AuditActor? Actor);

    public sealed record AuditActor(string Login, string DisplayName);

    public sealed record AuditEventPage(IReadOnlyList<AuditEventEntry> Items, int Total);
}
