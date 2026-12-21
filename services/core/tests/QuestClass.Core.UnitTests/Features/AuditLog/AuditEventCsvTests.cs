using System.Text;
using QuestClass.Core.Common.AuditLog;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.AuditLog.Export;
using QuestClass.Core.Repositories;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.AuditLog
{
    public sealed class AuditEventCsvTests
    {
        // 23:30 UTC on 31 December is already New Year's Day in Poland.
        private static readonly DateTimeOffset _at = new(2026, 12, 31, 23, 30, 0, TimeSpan.Zero);

        private static readonly User _student = new()
        {
            Login = "kwojcik",
            FirstName = "Katarzyna",
            LastName = "Wójcik",
            Role = Role.Student,
            CreatedAt = DateTimeOffset.UtcNow
        };

        [Fact]
        public void Build_ShouldWriteThePolishHeaderAndOneRowPerEntryInPolishTime()
        {
            var entry = new AuditEventEntry(
                AuditEvents.RoleChanged(Guid.CreateVersion7(), _student, Role.Student, Role.Teacher, _at),
                new AuditActor("admin", "Anna Administratorka"));

            var text = Encoding.UTF8.GetString(AuditEventCsv.Build([entry])[3..]);

            text.ShouldBe(
                "Data;Rodzaj;Kto;Czego dotyczy;Szczegóły\r\n" +
                "2027-01-01 00:30:00;Zmiana roli;Anna Administratorka (admin);Katarzyna Wójcik (kwojcik);" +
                "Rola: student → nauczyciel\r\n");
        }

        [Fact]
        public void Build_ShouldLeaveWhoEmptyForAFailedLogin()
        {
            var entry = new AuditEventEntry(
                AuditEvents.LoginFailed("jkowalski", AuditEvents.LoginFailureReasons.InvalidCredentials, _at),
                Actor: null);

            var row = Encoding.UTF8.GetString(AuditEventCsv.Build([entry])[3..]).Split("\r\n")[1];

            row.ShouldBe("2027-01-01 00:30:00;Nieudane logowanie;;;Login: jkowalski, powód: błędny login lub hasło");
        }

        [Fact]
        public void Describe_ShouldSumUpAnImport()
        {
            AuditEventCsv.Describe(AuditEvents.AccountsImported(Guid.CreateVersion7(), "konta.csv", 30, 5, _at))
                .ShouldBe("Plik: konta.csv, dodano: 30, pominięto: 5");
        }

        [Fact]
        public void Describe_ShouldSumUpAPublishedAndARemovedSystemMessage()
        {
            var message = new SystemMessage
            {
                Text = "Przerwa techniczna",
                Level = SystemMessageLevels.Warning,
                ExpiresAt = new DateTimeOffset(2027, 1, 2, 7, 0, 0, TimeSpan.Zero),
                UpdatedAt = _at,
                UpdatedById = Guid.CreateVersion7()
            };

            AuditEventCsv.Describe(AuditEvents.SystemMessagePublished(Guid.CreateVersion7(), message, _at))
                .ShouldBe("Opublikowano (ostrzeżenie, wygasa 2027-01-02 08:00): Przerwa techniczna");
            AuditEventCsv.Describe(AuditEvents.SystemMessageRemoved(Guid.CreateVersion7(), _at))
                .ShouldBe("Usunięto komunikat");
        }

        [Fact]
        public void Describe_WhenTheTypeHasNoDetails_ShouldBeEmpty()
        {
            var group = new Group { Name = "Algorytmy", TeacherId = Guid.CreateVersion7(), CreatedAt = _at };

            AuditEventCsv.Describe(AuditEvents.GroupArchived(Guid.CreateVersion7(), group, _at)).ShouldBeEmpty();
        }

        [Fact]
        public void Build_ShouldDefuseAGroupNameThatLooksLikeAFormula()
        {
            var group = new Group
            {
                Name = "=HYPERLINK(\"http://zly.example\";\"Kliknij\")",
                TeacherId = Guid.CreateVersion7(),
                CreatedAt = _at
            };
            var entry = new AuditEventEntry(
                AuditEvents.GroupArchived(group.TeacherId, group, _at),
                new AuditActor("nauczyciel", "Jan Kowalski"));

            var row = Encoding.UTF8.GetString(AuditEventCsv.Build([entry])[3..]).Split("\r\n")[1];

            row.ShouldContain(";\"'=HYPERLINK(\"\"http://zly.example\"\";\"\"Kliknij\"\")\";");
        }
    }
}
