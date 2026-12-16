using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Courses
{
    public sealed class ActivityEndpointTests : CourseTestBase
    {
        private static readonly DateTimeOffset _meetingStart = new(2026, 12, 16, 10, 0, 0, TimeSpan.Zero);

        public ActivityEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Create_ShouldStoreOnlyTheFieldsOfEachKind()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");

            var page = await CreateActivityAsync(section.Id, new
            {
                kind = "page",
                title = " Sylabus ",
                body = " Zasady ",
                url = "https://ignored.example",
                place = "ignored"
            });
            var link = await CreateActivityAsync(section.Id, new { kind = "link", title = "Repozytorium", url = " https://github.com/x " });
            var meeting = await CreateActivityAsync(section.Id, new
            {
                kind = "meeting",
                title = "Konsultacje",
                startsAt = _meetingStart,
                endsAt = _meetingStart.AddHours(1),
                place = "Sala 101",
                url = "https://meet.example/room",
                body = "ignored"
            });

            (page.Kind, page.Title, page.Body, page.Url, page.StartsAt, page.Place).ShouldBe(("page", "Sylabus", "Zasady", null, null, null));
            (link.Body, link.Url, link.Place).ShouldBe((null, "https://github.com/x", null));
            (meeting.Body, meeting.Url, meeting.StartsAt, meeting.EndsAt, meeting.Place)
                .ShouldBe((null, "https://meet.example/room", _meetingStart, _meetingStart.AddHours(1), "Sala 101"));
            page.File.ShouldBeNull();
            (await GetCourseAsync(Student)).Sections[0].Activities.Select(activity => activity.Title)
                .ShouldBe(["Sylabus", "Repozytorium", "Konsultacje"]);
        }

        [Theory]
        [MemberData(nameof(InvalidActivities))]
        public async Task Create_WithInvalidFields_ShouldReturnTheErrorUnderTheField(object body, string field)
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");

            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/sections/{section.Id}/activities", body);

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue();
        }

        public static TheoryData<object, string> InvalidActivities()
        {
            return new TheoryData<object, string>
            {
                { new { kind = "survey", title = "Ankieta" }, "Kind" },
                { new { kind = "file", title = "Plik" }, "Kind" },
                { new { kind = "page", title = "" }, "Title" },
                { new { kind = "page", title = "Strona", body = new string('x', 20_001) }, "Body" },
                { new { kind = "link", title = "Link" }, "Url" },
                { new { kind = "link", title = "Link", url = "ftp://example.com" }, "Url" },
                { new { kind = "link", title = "Link", url = "javascript:alert(1)" }, "Url" },
                { new { kind = "meeting", title = "Spotkanie" }, "StartsAt" },
                { new { kind = "meeting", title = "Spotkanie", startsAt = _meetingStart, endsAt = _meetingStart.AddHours(-1) }, "EndsAt" }
            };
        }

        [Fact]
        public async Task HiddenActivity_ShouldBeSentToTheTeacherButNeverToAStudent()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            await CreatePageAsync(section.Id, "Widoczna");
            await CreatePageAsync(section.Id, "Szkic rozwiązania", hidden: true);

            (await GetCourseAsync(Teacher)).Sections[0].Activities.Count.ShouldBe(2);
            (await GetCourseAsync(Student)).Sections[0].Activities.ShouldHaveSingleItem().Title.ShouldBe("Widoczna");
        }

        [Fact]
        public async Task Patch_ShouldChangeOnlyTheSentFieldsAndClearTheMeetingRoomAndEndWithNull()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var meeting = await CreateActivityAsync(section.Id, new
            {
                kind = "meeting",
                title = "Konsultacje",
                summary = "Opis",
                startsAt = _meetingStart,
                endsAt = _meetingStart.AddHours(1),
                place = "Sala 101",
                url = "https://meet.example/room"
            });

            var renamed = await PatchAsync(meeting.Id, new { title = "Konsultacje (zmiana)" });
            var cleared = await PatchAsync(meeting.Id, new { url = (string?)null, endsAt = (DateTimeOffset?)null });

            (renamed.Title, renamed.Summary, renamed.Place, renamed.Url).ShouldBe(("Konsultacje (zmiana)", "Opis", "Sala 101", "https://meet.example/room"));
            (cleared.Url, cleared.EndsAt, cleared.StartsAt, cleared.Place).ShouldBe((null, null, _meetingStart, "Sala 101"));
        }

        [Fact]
        public async Task MeetingTimes_WithAZoneOffset_ShouldBeStoredAsTheSameMomentInUtc()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var startsAt = new DateTimeOffset(2026, 12, 16, 10, 0, 0, TimeSpan.FromHours(1));
            var later = startsAt.AddDays(7);

            var meeting = await CreateActivityAsync(
                section.Id,
                new { kind = "meeting", title = "Konsultacje", startsAt, endsAt = startsAt.AddHours(1) });
            var moved = await PatchAsync(meeting.Id, new { startsAt = later, endsAt = later.AddHours(2) });

            ShouldBeUtc(meeting.StartsAt, startsAt);
            ShouldBeUtc(meeting.EndsAt, startsAt.AddHours(1));
            ShouldBeUtc(moved.StartsAt, later);
            ShouldBeUtc(moved.EndsAt, later.AddHours(2));
            var stored = (await GetCourseAsync(Student)).Sections[0].Activities.ShouldHaveSingleItem();
            ShouldBeUtc(stored.StartsAt, later);
            ShouldBeUtc(stored.EndsAt, later.AddHours(2));
        }

        [Fact]
        public async Task Patch_ShouldCheckTheNewEndAgainstTheStoredStartAndKeepTheLinkAddress()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var meeting = await CreateActivityAsync(section.Id, new { kind = "meeting", title = "Spotkanie", startsAt = _meetingStart });
            var link = await CreateActivityAsync(section.Id, new { kind = "link", title = "Link", url = "https://example.com" });

            var badEnd = await SendAsAsync(
                Teacher, HttpMethod.Patch, $"{CourseUrl}/activities/{meeting.Id}", new { endsAt = _meetingStart.AddMinutes(-5) });
            var noUrl = await SendAsAsync(
                Teacher, HttpMethod.Patch, $"{CourseUrl}/activities/{link.Id}", new { url = (string?)null });

            (await badEnd.ShouldBeProblemAsync(HttpStatusCode.BadRequest)).GetProperty("errors").TryGetProperty("EndsAt", out _).ShouldBeTrue();
            (await noUrl.ShouldBeProblemAsync(HttpStatusCode.BadRequest)).GetProperty("errors").TryGetProperty("Url", out _).ShouldBeTrue();
            var stored = (await GetCourseAsync(Teacher)).Sections[0].Activities;
            stored.Single(activity => activity.Id == meeting.Id).EndsAt.ShouldBeNull();
            stored.Single(activity => activity.Id == link.Id).Url.ShouldBe("https://example.com");
        }

        [Fact]
        public async Task Patch_WithSectionId_ShouldMoveTheActivityToTheEndOfThatSection()
        {
            await GivenGroupAsync();
            var first = await CreateSectionAsync("Tydzień 1");
            var second = await CreateSectionAsync("Tydzień 2");
            var moved = await CreatePageAsync(first.Id, "Przenoszona");
            await CreatePageAsync(second.Id, "Już tam jest");

            var response = await PatchAsync(moved.Id, new { sectionId = second.Id, hidden = true });

            (response.SectionId, response.Hidden).ShouldBe((second.Id, true));
            var sections = (await GetCourseAsync(Teacher)).Sections;
            sections[0].Activities.ShouldBeEmpty();
            sections[1].Activities.Select(activity => activity.Title).ShouldBe(["Już tam jest", "Przenoszona"]);
        }

        [Fact]
        public async Task Reorder_ShouldSaveTheOrderInsideTheSection()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var a = await CreatePageAsync(section.Id, "A");
            var b = await CreatePageAsync(section.Id, "B");

            var response = await SendAsAsync(
                Teacher, HttpMethod.Put, $"{CourseUrl}/sections/{section.Id}/activities/order", new { activityIds = new[] { b.Id, a.Id } });
            var invalid = await SendAsAsync(
                Teacher, HttpMethod.Put, $"{CourseUrl}/sections/{section.Id}/activities/order", new { activityIds = new[] { b.Id } });

            (await response.Content.ReadFromJsonAsync<List<CourseActivityResponse>>())!.Select(activity => activity.Title)
                .ShouldBe(["B", "A"]);
            (await invalid.ShouldBeProblemAsync(HttpStatusCode.BadRequest)).GetProperty("errors").TryGetProperty("ActivityIds", out _)
                .ShouldBeTrue();
            (await GetCourseAsync(Teacher)).Sections[0].Activities.Select(activity => activity.Title).ShouldBe(["B", "A"]);
        }

        [Fact]
        public async Task Delete_ShouldRemoveOnlyThatActivity()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            var removed = await CreatePageAsync(section.Id, "Usuwana");
            await CreatePageAsync(section.Id, "Zostaje");

            var response = await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/activities/{removed.Id}");
            var again = await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/activities/{removed.Id}");

            response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await again.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
            (await GetCourseAsync(Teacher)).Sections[0].Activities.ShouldHaveSingleItem().Title.ShouldBe("Zostaje");
        }

        [Fact]
        public async Task ActivityOfAnotherCourse_ShouldBeNotFoundEvenThroughTheTeachersOwnCourse()
        {
            await GivenGroupAsync();
            var otherGroup = await AddGroupAsync(Teacher, "Bazy danych");
            var otherUrl = $"/api/core/groups/{otherGroup.Id}/course";
            var otherSection = await (await SendAsAsync(Teacher, HttpMethod.Post, $"{otherUrl}/sections", new { title = "Inny kurs" }))
                .Content.ReadFromJsonAsync<CourseSectionResponse>();
            var foreign = await (await SendAsAsync(
                    Teacher,
                    HttpMethod.Post,
                    $"{otherUrl}/sections/{otherSection!.Id}/activities",
                    new { kind = "page", title = "Obca strona" }))
                .Content.ReadFromJsonAsync<CourseActivityResponse>();
            var ownSection = await CreateSectionAsync("Tydzień 1");

            var patch = await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/activities/{foreign!.Id}", new { title = "X" });
            var delete = await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/activities/{foreign.Id}");
            var moveIn = await SendAsAsync(
                Teacher, HttpMethod.Patch, $"{otherUrl}/activities/{foreign.Id}", new { sectionId = ownSection.Id });

            (await patch.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
            (await delete.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
            (await moveIn.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.SectionNotFound");
        }

        private async Task<CourseActivityResponse> PatchAsync(Guid activityId, object body)
        {
            var response = await SendAsAsync(Teacher, HttpMethod.Patch, $"{CourseUrl}/activities/{activityId}", body);
            response.StatusCode.ShouldBe(HttpStatusCode.OK);

            return (await response.Content.ReadFromJsonAsync<CourseActivityResponse>())!;
        }
    }
}
