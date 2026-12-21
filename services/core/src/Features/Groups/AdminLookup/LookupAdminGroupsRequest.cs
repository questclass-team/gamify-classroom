namespace QuestClass.Core.Features.Groups.AdminLookup
{
    /// <summary>The query of GET /api/core/admin/groups.</summary>
    public sealed class LookupAdminGroupsRequest
    {
        public const int MaxIds = 50;

        /// <summary>Group ids separated by commas, 1 to 50.</summary>
        public string? Ids { get; init; }

        /// <summary>The parts of <see cref="Ids"/>, trimmed, empty ones left out, each once.</summary>
        public static IReadOnlyList<string> SplitIds(string? ids)
        {
            return (ids ?? string.Empty)
                .Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();
        }
    }
}
