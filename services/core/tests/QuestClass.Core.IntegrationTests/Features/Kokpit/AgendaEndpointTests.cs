using System.Net;
using System.Text.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Kokpit.GetAgenda;
using QuestClass.Core.IntegrationTests.Features.Quizzes;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Kokpit
{
    public sealed class AgendaEndpointTests : QuizTestBase
    {
        private static readonly DateTimeOffset _day = new(2030, 5, 10, 0, 0, 0, TimeSpan.Zero);

        public AgendaEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Agenda_ShouldListWhatTouchesTheRangeSoonestFirst()
        {
            await GivenGroupAsync();
            var section = (await CreateSectionAsync("Tydzień 1")).Id;
            await CreatePageAsync(section, "Strona");
            await MeetingAsync(section, "Skończone", _day.AddHours(-3), _day.AddSeconds(-1));
            await MeetingAsync(section, "Kończy się", _day.AddHours(-1), _day);
            await MeetingAsync(section, "Bez końca", _day);
            await AssignmentAsync(section, "Raport", _day.AddHours(5));
            await AssignmentAsync(section, "Termin na granicy", _day.AddDays(1));
            await CreateActivityAsync(section, new { kind = "quiz", title = "Bez daty" });

            var items = await AgendaAsync(Student);

            items.Select(item => item.Title).ShouldBe(["Kończy się", "Bez końca", "Raport"]);
            var meeting = items[0];
            meeting.Id.ShouldBe($"meeting:{meeting.ActivityId}");
            meeting.GroupName.ShouldBe("Algorytmy");
            meeting.EndsAt.ShouldBe(_day);
            meeting.Place.ShouldBe("A1-33");
            meeting.MyStatus.ShouldBeNull();
            items[2].At.ShouldBe(_day.AddHours(5));
            items[2].EndsAt.ShouldBeNull();
            items[2].MyStatus.ShouldBe("none");
        }

        [Fact]
        public async Task Agenda_ShouldShowHiddenItemsToTheTeacherOnly()
        {
            await GivenGroupAsync();
            var section = (await CreateSectionAsync("Tydzień 1")).Id;
            await AssignmentAsync(section, "Tajne", _day, hidden: true);

            var item = (await AgendaAsync(Teacher)).ShouldHaveSingleItem();
            item.Hidden.ShouldBeTrue();
            item.MyStatus.ShouldBeNull();
            (await AgendaAsync(Student)).ShouldBeEmpty();
        }

        [Fact]
        public async Task Agenda_ShouldCoverOnlyTheCallersGroups()
        {
            await GivenGroupAsync();
            var section = (await CreateSectionAsync("Tydzień 1")).Id;
            await AssignmentAsync(section, "Raport", _day);
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var outsider = await AddUserAsync("anowak");

            (await AgendaAsync(otherTeacher)).ShouldBeEmpty();
            (await AgendaAsync(outsider)).ShouldBeEmpty();
        }

        [Fact]
        public async Task Agenda_ShouldShowTheStudentsOwnStatus()
        {
            var closesAt = DateTimeOffset.UtcNow.AddDays(3);
            await GivenQuizAsync(closesAt: closesAt);
            var essay = await AssignmentAsync(SectionId, "Raport", closesAt.AddHours(1));
            (await SendAsAsync(
                    Teacher,
                    HttpMethod.Put,
                    $"{CourseUrl}/activities/{essay}/submissions/{Student.Id}/grade",
                    new { points = 5, feedback = "" }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            await TakeAsync("4");
            var classmate = await AddUserAsync("anowak");
            await AddGroupMemberAsync(Group, classmate);

            (await AgendaAsync(Student, DateTimeOffset.UtcNow, closesAt.AddDays(1)))
                .Select(item => (item.Kind, item.MyStatus)).ShouldBe([("quiz", "graded"), ("assignment", "graded")]);
            (await AgendaAsync(classmate, DateTimeOffset.UtcNow, closesAt.AddDays(1)))
                .Select(item => item.MyStatus).ShouldBe(["none", "none"]);
        }

        [Fact]
        public async Task Agenda_ShouldReturnTheShapeTheFrontendReads()
        {
            await GivenGroupAsync();
            await MeetingAsync((await CreateSectionAsync("Tydzień 1")).Id, "Wykład", _day);

            var body = await ReadAsync<JsonElement>(await SendAsAsync(Teacher, HttpMethod.Get, Url(_day, _day.AddDays(1))));

            // frontend/src/api/kokpit.ts: AgendaItem
            body[0].EnumerateObject().Select(property => property.Name).ShouldBe([
                "id", "kind", "groupId", "groupName", "activityId", "title", "at", "endsAt", "place", "url", "hidden",
                "myStatus"
            ]);
        }

        [Fact]
        public async Task Agenda_WithAWrongRange_ShouldReturnBadRequestNamingIt()
        {
            await GivenGroupAsync();

            var missing = await (await SendAsAsync(Student, HttpMethod.Get, "/api/core/me/agenda"))
                .ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            var tooLong = await (await SendAsAsync(Student, HttpMethod.Get, Url(_day, _day.AddDays(101))))
                .ShouldBeProblemAsync(HttpStatusCode.BadRequest);

            missing.GetProperty("errors").EnumerateObject().Select(error => error.Name).ShouldBe(["From", "To"], ignoreOrder: true);
            tooLong.GetProperty("errors").GetProperty("To")[0].GetString().ShouldBe("The range may span at most 100 days.");
        }

        private static string Url(DateTimeOffset from, DateTimeOffset to)
        {
            return $"/api/core/me/agenda?from={from.UtcDateTime:yyyy-MM-ddTHH:mm:ssZ}&to={to.UtcDateTime:yyyy-MM-ddTHH:mm:ssZ}";
        }

        private async Task<List<AgendaItemResponse>> AgendaAsync(
            User caller,
            DateTimeOffset? from = null,
            DateTimeOffset? to = null)
        {
            return await ReadAsync<List<AgendaItemResponse>>(
                await SendAsAsync(caller, HttpMethod.Get, Url(from ?? _day, to ?? _day.AddDays(1))));
        }

        private Task MeetingAsync(Guid section, string title, DateTimeOffset startsAt, DateTimeOffset? endsAt = null)
        {
            return CreateActivityAsync(section, new { kind = "meeting", title, startsAt, endsAt, place = "A1-33" });
        }

        private async Task<Guid> AssignmentAsync(Guid section, string title, DateTimeOffset dueAt, bool hidden = false)
        {
            return (await CreateActivityAsync(
                section,
                new { kind = "assignment", title, body = "Treść", dueAt, maxPoints = 10, lateAllowed = false, hidden })).Id;
        }
    }
}
