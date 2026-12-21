using System.Globalization;
using System.Text.Json;
using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Common.Csv;
using QuestClass.Core.Common.Time;
using QuestClass.Core.Entities;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.AuditLog.Export
{
    /// <summary>
    /// The event log as a CSV file for people: Polish headers and names, times in Poland, details as a sentence.
    /// </summary>
    public static class AuditEventCsv
    {
        public static readonly IReadOnlyList<string> Header = ["Data", "Rodzaj", "Kto", "Czego dotyczy", "Szczegóły"];

        public static byte[] Build(IEnumerable<AuditEventEntry> entries)
        {
            var csv = new CsvBuilder();
            csv.AddRow(Header.Select(header => (CsvCell)header));

            foreach (var entry in entries)
            {
                var auditEvent = entry.Event;

                csv.AddRow(
                    auditEvent.At.ToPolishTime().ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture),
                    TypeLabel(auditEvent.Type),
                    entry.Actor is null ? null : $"{entry.Actor.DisplayName} ({entry.Actor.Login})",
                    auditEvent.TargetLabel,
                    Describe(auditEvent));
            }

            return csv.ToBytes();
        }

        public static string TypeLabel(string type)
        {
            return type switch
            {
                AuditEventTypes.LoginFailed => "Nieudane logowanie",
                AuditEventTypes.AccountsImported => "Import kont",
                AuditEventTypes.RoleChanged => "Zmiana roli",
                AuditEventTypes.GroupArchived => "Archiwizacja grupy",
                AuditEventTypes.GroupRestored => "Przywrócenie grupy",
                AuditEventTypes.AccountDeleted => "Usunięcie konta",
                AuditEventTypes.AccountRestored => "Przywrócenie konta",
                AuditEventTypes.SystemMessageChanged => "Komunikat systemowy",
                _ => type
            };
        }

        /// <summary>The details of the entry as one Polish sentence; empty when the type has none.</summary>
        public static string Describe(AuditEvent auditEvent)
        {
            using var document = JsonDocument.Parse(auditEvent.Details);
            var details = document.RootElement;

            return auditEvent.Type switch
            {
                AuditEventTypes.LoginFailed =>
                    $"Login: {Text(details, "login")}, powód: {ReasonLabel(Text(details, "reason"))}",
                AuditEventTypes.AccountsImported =>
                    $"Plik: {Text(details, "fileName")}, dodano: {Text(details, "added")}, " +
                    $"pominięto: {Text(details, "skipped")}",
                AuditEventTypes.RoleChanged =>
                    $"Rola: {RoleLabel(Text(details, "from"))} → {RoleLabel(Text(details, "to"))}",
                AuditEventTypes.SystemMessageChanged => DescribeSystemMessage(details),
                _ => details.EnumerateObject().Any() ? details.GetRawText() : string.Empty
            };
        }

        private static string DescribeSystemMessage(JsonElement details)
        {
            if (Text(details, "action") != AuditEvents.SystemMessageActions.Published)
            {
                return "Usunięto komunikat";
            }

            var level = Text(details, "level") == SystemMessageLevels.Warning ? "ostrzeżenie" : "informacja";
            var expires = details.TryGetProperty("expiresAt", out var expiresAt)
                && expiresAt.TryGetDateTimeOffset(out var time)
                    ? time.ToPolishTime().ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture)
                    : string.Empty;

            return $"Opublikowano ({level}, wygasa {expires}): {Text(details, "text")}";
        }

        private static string ReasonLabel(string reason)
        {
            return reason switch
            {
                AuditEvents.LoginFailureReasons.InvalidCredentials => "błędny login lub hasło",
                AuditEvents.LoginFailureReasons.AccountNotImported => "konta nie ma w systemie",
                AuditEvents.LoginFailureReasons.AccountDeleted => "konto zostało usunięte",
                _ => reason
            };
        }

        private static string RoleLabel(string role)
        {
            return role switch
            {
                "admin" => "administrator",
                "teacher" => "nauczyciel",
                "student" => "student",
                _ => role
            };
        }

        private static string Text(JsonElement details, string name)
        {
            if (!details.TryGetProperty(name, out var value))
            {
                return string.Empty;
            }

            return value.ValueKind == JsonValueKind.String
                ? value.GetString() ?? string.Empty
                : value.GetRawText();
        }
    }
}
