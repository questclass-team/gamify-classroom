using System.Globalization;
using QuestClass.Core.Features.AuditLog.Shared;

namespace QuestClass.Core.Features.AuditLog.List
{
    /// <summary>
    /// The query of GET /api/core/admin/events. Every value is read as text and checked by
    /// <see cref="ListAuditEventsValidator"/>, so a wrong one is a 400 keyed by its name (errors.From, errors.Page).
    /// </summary>
    public sealed class ListAuditEventsRequest : IAuditEventFilterRequest
    {
        public const int DefaultPageSize = 50;
        public const int MaxPageSize = 200;

        /// <summary>One type or several separated by commas, e.g. <c>role_changed,group_archived</c>.</summary>
        public string? Type { get; init; }

        /// <summary>The login of who did it, in any letter case.</summary>
        public string? Actor { get; init; }

        /// <summary>From this moment (ISO 8601), included.</summary>
        public string? From { get; init; }

        /// <summary>Up to this moment (ISO 8601), not included.</summary>
        public string? To { get; init; }

        /// <summary>The page, from 1 (default 1).</summary>
        public string? Page { get; init; }

        /// <summary>Entries on a page, 1 to 200 (default 50).</summary>
        public string? PageSize { get; init; }

        /// <summary>A whole number from <paramref name="min"/> to <paramref name="max"/>; no value gives the default.</summary>
        public static bool TryParseNumber(string? value, int defaultValue, int min, int max, out int number)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                number = defaultValue;
                return true;
            }

            return int.TryParse(value.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out number)
                && number >= min
                && number <= max;
        }
    }
}
