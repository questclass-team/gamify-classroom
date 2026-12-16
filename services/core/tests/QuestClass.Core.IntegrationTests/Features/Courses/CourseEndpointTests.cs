using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Courses
{
    public sealed class CourseEndpointTests : CourseTestBase
    {
        public CourseEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Get_ACourseNobodyFilledIn_ShouldBeEmptyAndEditableOnlyByTheTeacher()
        {
            await GivenGroupAsync();

            var teacherView = await GetCourseAsync(Teacher);
            var studentView = await GetCourseAsync(Student);

            teacherView.ShouldBe(teacherView with
            {
                GroupId = Group.Id,
                Name = "Algorytmy",
                TeacherName = "Jan Kowalski",
                About = "",
                Code = "",
                StartsOn = null,
                EndsOn = null,
                Banner = null,
                CanEdit = true
            });
            teacherView.Breaks.ShouldBeEmpty();
            teacherView.Sections.ShouldBeEmpty();
            teacherView.Announcements.ShouldBeEmpty();
            studentView.CanEdit.ShouldBeFalse();
        }

        [Fact]
        public async Task Get_ShouldReturnTheCourseShapeTheFrontendExpects()
        {
            await GivenGroupAsync();
            var section = await CreateSectionAsync("Tydzień 1");
            await CreatePageAsync(section.Id, "Sylabus");
            await CreateAnnouncementAsync("Witamy", "Pierwsze zajęcia w środę.");

            var body = await (await SendAsAsync(Teacher, HttpMethod.Get, CourseUrl)).Content.ReadFromJsonAsync<JsonElement>();

            // frontend/src/api/course.ts: Course, CourseSection, CourseActivity, CourseAnnouncement
            Names(body).ShouldBe([
                "groupId", "name", "teacherName", "about", "code", "startsOn", "endsOn", "breaks", "banner", "sections",
                "announcements", "canEdit"
            ]);
            Names(body.GetProperty("sections")[0]).ShouldBe(["id", "title", "summary", "activities"]);
            Names(body.GetProperty("sections")[0].GetProperty("activities")[0]).ShouldBe([
                "id", "sectionId", "kind", "title", "summary", "hidden", "body", "url", "startsAt", "endsAt", "place",
                "file", "dueAt", "maxPoints", "lateAllowed", "quiz", "myResult", "submissionCounts", "createdAt", "updatedAt"
            ]);
            Names(body.GetProperty("announcements")[0])
                .ShouldBe(["id", "title", "body", "authorName", "createdAt", "updatedAt"]);
        }

        [Fact]
        public async Task Put_ShouldSaveTrimmedDetailsWithBreaksInOrder()
        {
            await GivenGroupAsync();

            var response = await SendAsAsync(Teacher, HttpMethod.Put, CourseUrl, new
            {
                about = "  Kurs algorytmów  ",
                code = " ALG-1 ",
                startsOn = "2026-10-01",
                endsOn = "2027-01-31",
                breaks = new[]
                {
                    new { startsOn = "2026-12-22", endsOn = "2027-01-06", label = " Ferie świąteczne " },
                    new { startsOn = "2026-11-11", endsOn = "2026-11-11", label = "Święto" }
                }
            });

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var course = await GetCourseAsync(Student);
            course.About.ShouldBe("Kurs algorytmów");
            course.Code.ShouldBe("ALG-1");
            course.StartsOn.ShouldBe(new DateOnly(2026, 10, 1));
            course.EndsOn.ShouldBe(new DateOnly(2027, 1, 31));
            course.Breaks.ShouldBe([
                new CourseBreakResponse(new DateOnly(2026, 11, 11), new DateOnly(2026, 11, 11), "Święto"),
                new CourseBreakResponse(new DateOnly(2026, 12, 22), new DateOnly(2027, 1, 6), "Ferie świąteczne")
            ]);
        }

        [Fact]
        public async Task Put_AgainWithEmptyValues_ShouldClearTheDetails()
        {
            await GivenGroupAsync();
            await SendAsAsync(Teacher, HttpMethod.Put, CourseUrl, new
            {
                about = "Opis",
                code = "K",
                startsOn = "2026-10-01",
                endsOn = "2027-01-31",
                breaks = Array.Empty<object>()
            });

            var response = await SendAsAsync(Teacher, HttpMethod.Put, CourseUrl, new
            {
                about = "",
                code = "",
                startsOn = (string?)null,
                endsOn = (string?)null,
                breaks = Array.Empty<object>()
            });

            var course = (await response.Content.ReadFromJsonAsync<CourseResponse>())!;
            (course.About, course.Code, course.StartsOn, course.EndsOn).ShouldBe(("", "", null, null));
        }

        [Theory]
        [MemberData(nameof(InvalidDetails))]
        public async Task Put_WithInvalidDetails_ShouldReturnTheErrorUnderTheFormField(object details, string field)
        {
            await GivenGroupAsync();

            var response = await SendAsAsync(Teacher, HttpMethod.Put, CourseUrl, details);

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").EnumerateObject().Select(property => property.Name).ShouldBe([field]);
        }

        public static TheoryData<object, string> InvalidDetails()
        {
            var noBreaks = Array.Empty<object>();

            return new TheoryData<object, string>
            {
                { new { about = new string('a', 4001), code = "", startsOn = (string?)null, endsOn = (string?)null, breaks = noBreaks }, "About" },
                { new { about = "", code = new string('k', 41), startsOn = (string?)null, endsOn = (string?)null, breaks = noBreaks }, "Code" },
                { new { about = "", code = "", startsOn = "2026-10-01", endsOn = (string?)null, breaks = noBreaks }, "Term" },
                { new { about = "", code = "", startsOn = "2027-01-31", endsOn = "2026-10-01", breaks = noBreaks }, "Term" },
                {
                    new
                    {
                        about = "", code = "", startsOn = (string?)null, endsOn = (string?)null,
                        breaks = new[] { new { startsOn = "2026-12-22", endsOn = "2027-01-06", label = "Ferie" } }
                    },
                    "Breaks"
                },
                {
                    new
                    {
                        about = "", code = "", startsOn = "2026-10-01", endsOn = "2027-01-31",
                        breaks = new[] { new { startsOn = "2027-01-20", endsOn = "2027-02-10", label = "Poza semestrem" } }
                    },
                    "Breaks"
                },
                { new { about = "", code = "", startsOn = (string?)null, endsOn = (string?)null }, "Breaks" }
            };
        }

        [Fact]
        public async Task Get_ShouldReturnTheCourseOfAnArchivedGroupButNotLetAnyoneEditIt()
        {
            await GivenGroupAsync(archivedAt: DateTimeOffset.UtcNow);

            var course = await GetCourseAsync(Teacher);
            var put = await SendAsAsync(Teacher, HttpMethod.Put, CourseUrl, new
            {
                about = "",
                code = "",
                startsOn = (string?)null,
                endsOn = (string?)null,
                breaks = Array.Empty<object>()
            });

            course.CanEdit.ShouldBeFalse();
            (await put.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Groups.Archived");
        }

        [Fact]
        public async Task Get_ForSomeoneOutsideTheGroup_ShouldReturnNotFound()
        {
            await GivenGroupAsync();
            var otherTeacher = await AddUserAsync("mwisniewski", Role.Teacher);
            var outsider = await AddUserAsync("pzielinski");

            await (await SendAsAsync(otherTeacher, HttpMethod.Get, CourseUrl)).ShouldBeProblemAsync(HttpStatusCode.NotFound);
            await (await SendAsAsync(outsider, HttpMethod.Get, CourseUrl)).ShouldBeProblemAsync(HttpStatusCode.NotFound);
        }

        private static IEnumerable<string> Names(JsonElement element)
        {
            return element.EnumerateObject().Select(property => property.Name);
        }
    }
}
