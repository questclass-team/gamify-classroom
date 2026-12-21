using System.Text.Json;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.AuditLog.Shared
{
    /// <summary>One entry of the event log.</summary>
    /// <param name="Id">The entry's id.</param>
    /// <param name="At">When it happened (UTC).</param>
    /// <param name="Type">login_failed, accounts_imported, role_changed, group_archived, group_restored, account_deleted,
    /// account_restored or system_message_changed.</param>
    /// <param name="ActorLogin">Who did it; null for a failed login (the login that was tried is in details.login).</param>
    /// <param name="ActorName">"First Last" of who did it, as the account is called now.</param>
    /// <param name="TargetType">user, group, import, system_message or null.</param>
    /// <param name="TargetId">The id of the account or group it is about.</param>
    /// <param name="TargetLabel">How the target was called at the time: "First Last (login)", a group or file name.</param>
    /// <param name="Details">An object that depends on the type (docs/api.md).</param>
    public sealed record AuditEventResponse(
        Guid Id,
        DateTimeOffset At,
        string Type,
        string? ActorLogin,
        string? ActorName,
        string? TargetType,
        string? TargetId,
        string? TargetLabel,
        JsonElement Details);

    public static class AuditEventMappings
    {
        public static AuditEventResponse ToResponse(this AuditEventEntry entry)
        {
            var auditEvent = entry.Event;

            return new AuditEventResponse(
                auditEvent.Id,
                auditEvent.At,
                auditEvent.Type,
                entry.Actor?.Login,
                entry.Actor?.DisplayName,
                auditEvent.TargetType,
                auditEvent.TargetId,
                auditEvent.TargetLabel,
                ParseDetails(auditEvent.Details));
        }

        public static JsonElement ParseDetails(string details)
        {
            using var document = JsonDocument.Parse(details);

            // The element must outlive the document it was read from.
            return document.RootElement.Clone();
        }
    }
}
