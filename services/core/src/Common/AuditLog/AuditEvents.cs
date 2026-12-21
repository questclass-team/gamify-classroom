using System.Text.Json;
using QuestClass.Core.Common.Persistence;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.AuditLog
{
    /// <summary>
    /// Builds the entries of the event log, so every place that records one gives the same type the same shape of
    /// <c>details</c> (docs/api.md lists them).
    /// </summary>
    public static class AuditEvents
    {
        /// <summary>The values of <c>details.reason</c> of <see cref="AuditEventTypes.LoginFailed"/>.</summary>
        public static class LoginFailureReasons
        {
            /// <summary>The directory rejected the login and password.</summary>
            public const string InvalidCredentials = "invalid_credentials";

            /// <summary>The password was right, but the account was never imported.</summary>
            public const string AccountNotImported = "account_not_imported";

            /// <summary>The password was right, but an administrator deleted the account.</summary>
            public const string AccountDeleted = "account_deleted";
        }

        /// <summary>The values of <c>details.action</c> of <see cref="AuditEventTypes.SystemMessageChanged"/>.</summary>
        public static class SystemMessageActions
        {
            public const string Published = "published";
            public const string Removed = "removed";
        }

        private static readonly JsonSerializerOptions _jsonOptions = new(JsonSerializerDefaults.Web);

        /// <summary>Nobody signed in, so there is no actor: the login that was tried is in the details.</summary>
        public static AuditEvent LoginFailed(string login, string reason, DateTimeOffset at)
        {
            return Create(at, AuditEventTypes.LoginFailed, actorId: null, target: null, new { login, reason });
        }

        public static AuditEvent AccountsImported(
            Guid actorId,
            string fileName,
            int added,
            int skipped,
            DateTimeOffset at)
        {
            return Create(
                at,
                AuditEventTypes.AccountsImported,
                actorId,
                new Target(AuditTargetTypes.Import, Id: null, Label: fileName),
                new { fileName, added, skipped });
        }

        public static AuditEvent RoleChanged(Guid actorId, User user, Role from, Role to, DateTimeOffset at)
        {
            return Create(
                at,
                AuditEventTypes.RoleChanged,
                actorId,
                UserTarget(user),
                new { from = from.ToApiName(), to = to.ToApiName() });
        }

        public static AuditEvent AccountDeleted(Guid actorId, User user, DateTimeOffset at)
        {
            return Create(at, AuditEventTypes.AccountDeleted, actorId, UserTarget(user), new { });
        }

        public static AuditEvent AccountRestored(Guid actorId, User user, DateTimeOffset at)
        {
            return Create(at, AuditEventTypes.AccountRestored, actorId, UserTarget(user), new { });
        }

        public static AuditEvent GroupArchived(Guid actorId, Group group, DateTimeOffset at)
        {
            return Create(
                at,
                AuditEventTypes.GroupArchived,
                actorId,
                new Target(AuditTargetTypes.Group, group.Id.ToString(), group.Name),
                new { });
        }

        public static AuditEvent SystemMessagePublished(Guid actorId, SystemMessage message, DateTimeOffset at)
        {
            return Create(
                at,
                AuditEventTypes.SystemMessageChanged,
                actorId,
                new Target(AuditTargetTypes.SystemMessage, Id: null, Label: null),
                new
                {
                    action = SystemMessageActions.Published,
                    text = message.Text,
                    level = message.Level,
                    expiresAt = message.ExpiresAt
                });
        }

        public static AuditEvent SystemMessageRemoved(Guid actorId, DateTimeOffset at)
        {
            return Create(
                at,
                AuditEventTypes.SystemMessageChanged,
                actorId,
                new Target(AuditTargetTypes.SystemMessage, Id: null, Label: null),
                new { action = SystemMessageActions.Removed });
        }

        /// <summary>"First Last (login)", the way the log names an account.</summary>
        public static string UserLabel(User user)
        {
            return $"{user.DisplayName} ({user.Login})";
        }

        private static Target UserTarget(User user)
        {
            return new Target(AuditTargetTypes.User, user.Id.ToString(), UserLabel(user));
        }

        private static AuditEvent Create(DateTimeOffset at, string type, Guid? actorId, Target? target, object details)
        {
            return new AuditEvent
            {
                // The time the API returns is exactly the one PostgreSQL keeps.
                At = at.ToDatabasePrecision(),
                Type = type,
                ActorId = actorId,
                TargetType = target?.Type,
                TargetId = target?.Id,
                TargetLabel = Shorten(target?.Label),
                Details = JsonSerializer.Serialize(details, _jsonOptions)
            };
        }

        private static string? Shorten(string? label)
        {
            return label is { Length: > AuditEvent.TargetLabelMaxLength }
                ? label[..AuditEvent.TargetLabelMaxLength]
                : label;
        }

        private sealed record Target(string Type, string? Id, string? Label);
    }
}
