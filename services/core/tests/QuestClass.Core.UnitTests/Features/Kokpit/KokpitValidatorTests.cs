using QuestClass.Core.Common.Api;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Kokpit.CreateFolder;
using QuestClass.Core.Features.Kokpit.CreateNote;
using QuestClass.Core.Features.Kokpit.GetAgenda;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Features.Kokpit.UpdateFolder;
using QuestClass.Core.Features.Kokpit.UpdateNote;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Kokpit
{
    public sealed class KokpitValidatorTests
    {
        private static readonly CreateNoteRequest _note = new("Kupić kredę", null, null, "2026-12-28", "08:30", "azure");

        [Theory]
        [InlineData("2026-12-01T00:00:00Z", "2027-03-11T00:00:00Z")]
        [InlineData("2026-12-01T00:00:00Z", "2026-12-01T00:00:01Z")]
        public void Agenda_WhenTheRangeIsUpToAHundredDays_ShouldPass(string from, string to)
        {
            Agenda(from, to).ShouldBeEmpty();
        }

        [Theory]
        [InlineData(null, "2026-12-02T00:00:00Z", "From")]
        [InlineData("wczoraj", "2026-12-02T00:00:00Z", "From")]
        [InlineData("2026-12-01T00:00:00Z", null, "To")]
        [InlineData("2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z", "To")]
        [InlineData("2026-12-02T00:00:00Z", "2026-12-01T00:00:00Z", "To")]
        [InlineData("2026-12-01T00:00:00Z", "2027-03-11T00:00:01Z", "To")]
        public void Agenda_WhenTheRangeIsWrong_ShouldNameIt(string? from, string? to, string field)
        {
            Agenda(from, to).ShouldBe([field]);
        }

        [Fact]
        public void Agenda_WhenBothTimesAreMissing_ShouldNameBoth()
        {
            Agenda(null, null).ShouldBe(["From", "To"]);
        }

        [Fact]
        public void CreateNote_WhenEverythingIsRight_ShouldPass()
        {
            Errors(_note).ShouldBeEmpty();
            Errors(_note with { Text = $" {new string('a', 90)} ", Date = null, Time = "" }).ShouldBeEmpty();
        }

        [Fact]
        public void CreateNote_WhenAValueIsWrong_ShouldNameIt()
        {
            Errors(_note with { Text = "  " }).ShouldBe(["Text"]);
            Errors(_note with { Text = new string('a', 91) }).ShouldBe(["Text"]);
            Errors(_note with { Date = "2026-02-30" }).ShouldBe(["Date"]);
            Errors(_note with { Date = "28.12.2026" }).ShouldBe(["Date"]);
            Errors(_note with { Time = "24:00" }).ShouldBe(["Time"]);
            Errors(_note with { Time = "8:30" }).ShouldBe(["Time"]);
            Errors(_note with { Color = "green" }).ShouldBe(["Color"]);
            Errors(_note with { Color = null }).ShouldBe(["Color"]);
        }

        [Fact]
        public void UpdateNote_ShouldCheckOnlyWhatWasSent()
        {
            Errors(new UpdateNoteRequest(default, default, default, default, default, default, default)).ShouldBeEmpty();
            Errors(new UpdateNoteRequest(
                    new Optional<string?>(null),
                    default,
                    default,
                    new Optional<string?>("jutro"),
                    new Optional<string?>("rano"),
                    new Optional<string?>(null),
                    new Optional<bool?>(null)))
                .ShouldBe(["Text", "Date", "Time", "Color", "Done"]);
        }

        [Fact]
        public void Folders_WhenAValueIsWrong_ShouldNameIt()
        {
            var create = new CreateFolderValidator();
            create.Validate(new CreateFolderRequest(new string('a', 40), "cobalt", null)).IsValid.ShouldBeTrue();
            create.Validate(new CreateFolderRequest(new string('a', 41), "peri", null))
                .Errors.Select(error => error.PropertyName).ShouldBe(["Name", "Color"]);

            var update = new UpdateFolderValidator();
            update.Validate(new UpdateFolderRequest(default, default)).IsValid.ShouldBeTrue();
            update.Validate(new UpdateFolderRequest(new Optional<string?>(" "), new Optional<string?>(null)))
                .Errors.Select(error => error.PropertyName).ShouldBe(["Name", "Color"]);
        }

        [Theory]
        [InlineData("zajęcia", true)]
        [InlineData("ZAJĘCIA", true)]
        [InlineData("Zajecia", false)]
        public void IsNameTaken_ShouldIgnoreOnlyLetterCase(string name, bool taken)
        {
            var folder = new GroupFolder
            {
                OwnerId = Guid.Empty,
                Name = "Zajęcia",
                Color = "iris",
                CreatedAt = DateTimeOffset.UtcNow
            };

            FolderRules.IsNameTaken(name, [folder]).ShouldBe(taken);
            FolderRules.IsNameTaken(name, [folder], exceptId: folder.Id).ShouldBeFalse();
        }

        private static IEnumerable<string> Agenda(string? from, string? to)
        {
            return new GetAgendaValidator().Validate(new GetAgendaRequest { From = from, To = to })
                .Errors.Select(error => error.PropertyName);
        }

        private static IEnumerable<string> Errors(CreateNoteRequest request)
        {
            return new CreateNoteValidator().Validate(request).Errors.Select(error => error.PropertyName);
        }

        private static IEnumerable<string> Errors(UpdateNoteRequest request)
        {
            return new UpdateNoteValidator().Validate(request).Errors.Select(error => error.PropertyName);
        }
    }
}
