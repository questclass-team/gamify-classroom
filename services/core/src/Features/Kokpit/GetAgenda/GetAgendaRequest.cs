namespace QuestClass.Core.Features.Kokpit.GetAgenda
{
    /// <summary>The time range [from, to), both required; read as text so a wrong one is keyed by its name.</summary>
    public sealed class GetAgendaRequest
    {
        public const int MaxDays = 100;

        /// <summary>From this moment (ISO 8601).</summary>
        public string? From { get; init; }

        /// <summary>Up to this moment (ISO 8601), not included; at most 100 days after from.</summary>
        public string? To { get; init; }
    }
}
