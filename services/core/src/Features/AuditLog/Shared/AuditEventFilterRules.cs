using QuestClass.Core.Common.Api;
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
                || !QueryValues.TryParseTime(request.From, out var from)
                || !QueryValues.TryParseTime(request.To, out var to))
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

        /// <summary>[From, To) must not be empty; true when either end is missing or cannot be read.</summary>
        public static bool IsAfterFrom(string? from, string? to)
        {
            return !QueryValues.TryParseTime(from, out var start)
                || !QueryValues.TryParseTime(to, out var end)
                || start is null
                || end is null
                || end > start;
        }
    }
}
