using QuestClass.Core.Entities;

namespace QuestClass.Core.Repositories
{
    public interface ISystemMessageRepository
    {
        /// <summary>
        /// The message if it is still shown at <paramref name="now"/> (it expires after that), with the name of the
        /// administrator who published it; null when there is none.
        /// </summary>
        Task<SystemMessageEntry?> GetActiveAsync(DateTimeOffset now, CancellationToken cancellationToken = default);

        /// <summary>
        /// Replaces the message with <paramref name="message"/> and saves <paramref name="auditEvent"/>, in one
        /// transaction. Two administrators publishing at once both succeed; the later one stays.
        /// </summary>
        Task PublishAsync(SystemMessage message, AuditEvent auditEvent, CancellationToken cancellationToken = default);

        /// <summary>
        /// Removes the message and saves <paramref name="auditEvent"/>, in one transaction. False, with nothing saved,
        /// when there was no message to remove.
        /// </summary>
        Task<bool> RemoveAsync(AuditEvent auditEvent, CancellationToken cancellationToken = default);
    }

    public sealed record SystemMessageEntry(SystemMessage Message, string UpdatedByName);
}
