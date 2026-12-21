namespace QuestClass.Core.Entities
{
    /// <summary>
    /// One entry of the administrator's event log (NFR-02): what happened, when, who did it and to what. Entries are
    /// only ever added: nothing in the API changes or removes them.
    /// </summary>
    /// <remarks>
    /// The actor is kept as an id and read with its current login and name; the target is kept as it was at the time
    /// (a group renamed later still shows the name it had when it was archived).
    /// </remarks>
    public sealed class AuditEvent
    {
        public const int TypeMaxLength = 32;
        public const int TargetTypeMaxLength = 32;
        public const int TargetIdMaxLength = 64;
        public const int TargetLabelMaxLength = 200;

        public Guid Id { get; init; } = Guid.CreateVersion7();

        public required DateTimeOffset At { get; init; }

        /// <summary>One of <see cref="AuditEventTypes"/>.</summary>
        public required string Type { get; init; }

        /// <summary>The account that did it; null when nobody signed in did (a failed login).</summary>
        public Guid? ActorId { get; init; }

        /// <summary>One of <see cref="AuditTargetTypes"/>, or null when the event is about nothing in particular.</summary>
        public string? TargetType { get; init; }

        public string? TargetId { get; init; }

        /// <summary>How the target was called at the time, e.g. "Jan Kowalski (jkowalski)" or a group name.</summary>
        public string? TargetLabel { get; init; }

        /// <summary>A JSON object whose shape depends on <see cref="Type"/>; stored as jsonb.</summary>
        public required string Details { get; init; }
    }

    /// <summary>The kinds of entries in the event log, as the API names them.</summary>
    public static class AuditEventTypes
    {
        public const string LoginFailed = "login_failed";
        public const string AccountsImported = "accounts_imported";
        public const string RoleChanged = "role_changed";
        public const string GroupArchived = "group_archived";
        public const string GroupRestored = "group_restored";
        public const string AccountDeleted = "account_deleted";
        public const string AccountRestored = "account_restored";
        public const string SystemMessageChanged = "system_message_changed";

        /// <summary>Every type, in the order the API documents them.</summary>
        public static readonly IReadOnlyList<string> All =
        [
            LoginFailed,
            AccountsImported,
            RoleChanged,
            GroupArchived,
            GroupRestored,
            AccountDeleted,
            AccountRestored,
            SystemMessageChanged
        ];
    }

    /// <summary>What an event in the log can be about.</summary>
    public static class AuditTargetTypes
    {
        public const string User = "user";
        public const string Group = "group";
        public const string Import = "import";
        public const string SystemMessage = "system_message";
    }
}
