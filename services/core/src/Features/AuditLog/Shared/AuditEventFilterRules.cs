using System.Globalization;
using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.AuditLog.Shared
{
    public static class AuditEventFilterRules
    {
        /// <summary>The filter of a request that <see cref="AuditEventFilterValidator"/> has accepted.</summary>
        public static AuditEventFilter ToFilter(IAuditEventFilterRequest request)
        {
            if (!TryParseTypes(request.Type, out var types)
                || !TryParseTime(request.From, out var from)
                || !TryParseTime(request.To, out var to))
            {
                throw new InvalidOperationException("The request must be validated before it is handled.");
            }

            var actor = string.IsNullOrWhiteSpace(request.Actor) ? null : User.NormalizeLogin(request.Actor);

            return new AuditEventFilter(types, actor, from, to);
        }

        /// <summary>No value means any type; otherwise every comma-separated part must be a known type.</summary>
        public static bool TryParseTypes(string? value, out IReadOnlyList<string>? types)
        {
            types = null;

            if (string.IsNullOrWhiteSpace(value))
            {
                return true;
            }

            var parts = value
                .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
                .Distinct()
                .ToList();

            if (parts.Count == 0 || !parts.All(AuditEventTypes.All.Contains))
            {
                return false;
            }

            types = parts;
            return true;
        }

        /// <summary>
        /// No value means no limit. A time without an offset is read as UTC, so "2026-12-01" is midnight UTC.
        /// </summary>
        public static bool TryParseTime(string? value, out DateTimeOffset? time)
        {
            time = null;

            if (string.IsNullOrWhiteSpace(value))
            {
                return true;
            }

            if (!DateTimeOffset.TryParse(
                    value.Trim(),
                    CultureInfo.InvariantCulture,
                    DateTimeStyles.AssumeUniversal,
                    out var parsed))
            {
                return false;
            }

            time = parsed.ToUniversalTime();
            return true;
        }

        /// <summary>[From, To) must not be empty; true when either end is missing or cannot be read.</summary>
        public static bool IsAfterFrom(string? from, string? to)
        {
            return !TryParseTime(from, out var start)
                || !TryParseTime(to, out var end)
                || start is null
                || end is null
                || end > start;
        }
    }
}
