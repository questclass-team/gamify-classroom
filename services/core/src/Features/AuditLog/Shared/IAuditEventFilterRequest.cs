namespace QuestClass.Core.Features.AuditLog.Shared
{
    /// <summary>The filters the event log and its export share; every one may be left out.</summary>
    public interface IAuditEventFilterRequest
    {
        /// <summary>One type or several separated by commas, e.g. <c>role_changed,group_archived</c>.</summary>
        string? Type { get; }

        /// <summary>The login of who did it, in any letter case.</summary>
        string? Actor { get; }

        /// <summary>From this moment (ISO 8601), included.</summary>
        string? From { get; }

        /// <summary>Up to this moment (ISO 8601), not included.</summary>
        string? To { get; }
    }
}
