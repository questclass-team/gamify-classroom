using QuestClass.Core.Features.AuditLog.Shared;

namespace QuestClass.Core.Features.AuditLog.Export
{
    /// <summary>The query of GET /api/core/admin/events/export.csv: the same filters as the list, no pages.</summary>
    public sealed class ExportAuditEventsRequest : IAuditEventFilterRequest
    {
        /// <summary>One type or several separated by commas, e.g. <c>role_changed,group_archived</c>.</summary>
        public string? Type { get; init; }

        /// <summary>The login of who did it, in any letter case.</summary>
        public string? Actor { get; init; }

        /// <summary>From this moment (ISO 8601), included.</summary>
        public string? From { get; init; }

        /// <summary>Up to this moment (ISO 8601), not included.</summary>
        public string? To { get; init; }
    }
}
