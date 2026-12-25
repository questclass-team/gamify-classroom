using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using QuestClass.Core.Common.Time;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Features.Grades.Shared;
using QuestClass.Core.IntegrationTests.Features.Quizzes;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Grades
{
    /// <summary>The gradebook over real assignments and the quiz of <see cref="QuizTestBase"/> (5 points).</summary>
    public sealed class GradebookEndpointTests : QuizTestBase
    {
        public GradebookEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        private string GradesUrl => $"{CourseUrl}/grades";

        [Fact]
        public async Task Gradebook_ShouldShowEveryStudentWithGradesAndQuizScoresInCourseOrder()
        {
            await GivenQuizAsync();
            var other = await AddUserAsync("anowak", firstName: "Adam", lastName: "Nowak");
            await AddGroupMemberAsync(Group, other);
            await CreatePageAsync(SectionId, "Strona");
            await CreateSectionAsync("Pusta sekcja");
            var essay = await CreateAssignmentAsync("Raport");
            var hidden = await CreateAssignmentAsync("Ukryte", hidden: true);
            await TakeAsync("4", "2", "6");
            await TakeAsync("3");
            await GradeAsync(essay, Student, 7);

            var book = await GetGradebookAsync();

            book.GroupId.ShouldBe(Group.Id);
            book.GroupName.ShouldBe("Algorytmy");
            var section = book.Sections.ShouldHaveSingleItem();
            section.Title.ShouldBe("Tydzień 1");
            section.Items.Select(item => (item.ActivityId, item.Kind, item.MaxPoints, item.Hidden)).ShouldBe([
                (QuizId, "quiz", 5m, false),
                (essay.Id, "assignment", 10m, false),
                (hidden.Id, "assignment", 10m, true)
            ]);
            book.Students.Select(student => student.Login).ShouldBe(["anowak", "kwojcik"]);
            book.Students[0].Entries.ShouldAllBe(entry => entry.Status == "none" && entry.Points == null);

            var entries = book.Students[1].Entries;
            entries.Select(entry => entry.ActivityId).ShouldBe([QuizId, essay.Id, hidden.Id]);
            var attempts = (await GetMyQuizAsync()).Attempts;
            entries[0].Status.ShouldBe("graded");
            entries[0].Points.ShouldBe(5);
            entries[0].AttemptId.ShouldBe(attempts.Single(attempt => attempt.Number == 1).Id);
            entries[0].GradedBy.ShouldBeNull();
            entries[1].Status.ShouldBe("graded");
            entries[1].Points.ShouldBe(7);
            entries[1].GradedBy.ShouldBe("Jan Kowalski");
            entries[1].Feedback.ShouldBe("Dobrze.");
            entries[1].SubmittedAt.ShouldBeNull();
        }

        [Fact]
        public async Task Gradebook_ShouldReturnTheShapeTheFrontendReads()
        {
            await GivenQuizAsync();

            var body = await ReadAsync<JsonElement>(await SendAsAsync(Teacher, HttpMethod.Get, GradesUrl));

            // frontend/src/api/grades.ts: Gradebook
            Names(body).ShouldBe(["groupId", "groupName", "sections", "students"]);
            Names(body.GetProperty("sections")[0]).ShouldBe(["sectionId", "title", "items"]);
            Names(body.GetProperty("sections")[0].GetProperty("items")[0])
                .ShouldBe(["activityId", "kind", "title", "maxPoints", "dueAt", "hidden"]);
            var student = body.GetProperty("students")[0];
            Names(student).ShouldBe(["studentId", "displayName", "login", "entries"]);
            Names(student.GetProperty("entries")[0]).ShouldBe([
                "activityId", "status", "points", "missing", "late", "submittedAt", "gradedAt", "gradedBy", "feedback",
                "attemptId"
            ]);
        }

        [Fact]
        public async Task Gradebook_ShouldLeaveOutAQuizWithoutQuestionsAndStudentsWhoLeft()
        {
            await GivenEmptyQuizAsync();
            (await SendAsAsync(Teacher, HttpMethod.Delete, $"/api/core/groups/{Group.Id}/students/{Student.Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            var book = await GetGradebookAsync();

            book.Sections.ShouldBeEmpty();
            book.Students.ShouldBeEmpty();
        }

        [Fact]
        public async Task Gradebook_ShouldCountAnAttemptWhoseTimeRanOut()
        {
            await GivenQuizAsync(timeLimitMinutes: 10);
            var sheet = await StartAsync();
            await SaveAnswersAsync(sheet, "4");
            (await GetGradebookAsync()).Students[0].Entries[0].Status.ShouldBe("none");
            await SetDeadlineAsync(sheet.Attempt.Id, TimeSpan.FromMinutes(-5));

            var entry = (await GetGradebookAsync()).Students[0].Entries[0];

            entry.Status.ShouldBe("graded");
            entry.Points.ShouldBe(2);
        }

        [Fact]
        public async Task MyGrades_ShouldShowOnlyTheCallersOwnVisibleGrades()
        {
            await GivenQuizAsync();
            var other = await AddUserAsync("anowak", firstName: "Adam", lastName: "Nowak");
            await AddGroupMemberAsync(Group, other);
            var essay = await CreateAssignmentAsync("Raport");
            var overdue = await CreateAssignmentAsync("Spóźnione", dueAt: DateTimeOffset.UtcNow.AddDays(-1));
            await CreateAssignmentAsync("Tajne", hidden: true);
            await GradeAsync(essay, Student, 7);
            await GradeAsync(essay, other, 3);

            var response = await SendAsAsync(other, HttpMethod.Get, $"{GradesUrl}/me");

            var text = await response.Content.ReadAsStringAsync();
            text.ShouldNotContain("Tajne");
            text.ShouldNotContain(Student.Id.ToString());
            var grades = await ReadAsync<MyGradesResponse>(response);
            grades.Sections.Single().Items.Select(item => item.ActivityId).ShouldBe([QuizId, essay.Id, overdue.Id]);
            grades.Entries.Select(entry => (entry.Status, entry.Points, entry.Missing))
                .ShouldBe([("none", null, false), ("graded", 3m, false), ("none", null, true)]);
            Names(await ReadAsync<JsonElement>(await SendAsAsync(other, HttpMethod.Get, $"{GradesUrl}/me")))
                .ShouldBe(["groupId", "sections", "entries"]);
        }

        [Fact]
        public async Task Export_ShouldDownloadTheGradesWithTotals()
        {
            await GivenQuizAsync();
            var essay = await CreateAssignmentAsync("Raport");
            await CreateAssignmentAsync("Tajne", hidden: true);
            await TakeAsync("4");
            await GradeAsync(essay, Student, 7);

            var response = await SendAsAsync(Teacher, HttpMethod.Get, $"{GradesUrl}/export.csv");

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            response.Content.Headers.ContentType!.ToString().ShouldBe("text/csv; charset=utf-8");
            response.Content.Headers.ContentDisposition!.DispositionType.ShouldBe("attachment");
            response.Content.Headers.ContentDisposition.FileName
                .ShouldBe($"algorytmy-oceny-{PolishTime.Today(TimeProvider.System)}.csv");
            var bytes = await response.Content.ReadAsByteArrayAsync();
            bytes[..3].ShouldBe(new byte[] { 0xEF, 0xBB, 0xBF });
            Encoding.UTF8.GetString(bytes[3..]).ShouldBe(
                "Student;Login;Arytmetyka (max 5);Raport (max 10);Suma: Tydzień 1 (max 15);Razem (max 15);Procent\r\n" +
                "Katarzyna Wójcik;kwojcik;2;7;9;9;60\r\n");
        }

        [Fact]
        public async Task Grades_OfAnArchivedGroup_ShouldStayReadable()
        {
            await GivenQuizAsync();
            await ArchiveGroupAsync();

            (await SendAsAsync(Teacher, HttpMethod.Get, GradesUrl)).StatusCode.ShouldBe(HttpStatusCode.OK);
            (await SendAsAsync(Teacher, HttpMethod.Get, $"{GradesUrl}/export.csv")).StatusCode.ShouldBe(HttpStatusCode.OK);
            (await SendAsAsync(Student, HttpMethod.Get, $"{GradesUrl}/me")).StatusCode.ShouldBe(HttpStatusCode.OK);
        }

        [Theory]
        [InlineData("", Role.Teacher, HttpStatusCode.NotFound)]
        [InlineData("", Role.Student, HttpStatusCode.Forbidden)]
        [InlineData("", Role.Admin, HttpStatusCode.Forbidden)]
        [InlineData("/export.csv", Role.Teacher, HttpStatusCode.NotFound)]
        [InlineData("/export.csv", Role.Student, HttpStatusCode.Forbidden)]
        [InlineData("/export.csv", Role.Admin, HttpStatusCode.Forbidden)]
        [InlineData("/me", Role.Teacher, HttpStatusCode.Forbidden)]
        [InlineData("/me", Role.Student, HttpStatusCode.NotFound)]
        [InlineData("/me", Role.Admin, HttpStatusCode.Forbidden)]
        public async Task Grades_ForSomeoneOutsideTheGroup_ShouldBeRefused(string path, Role role, HttpStatusCode expected)
        {
            await GivenGroupAsync();
            var outsider = await AddUserAsync("ktos", role);

            await (await SendAsAsync(outsider, HttpMethod.Get, GradesUrl + path)).ShouldBeProblemAsync(expected);
        }

        [Fact]
        public async Task Grades_ForTheOtherRoleOfTheGroup_ShouldBeForbidden()
        {
            await GivenGroupAsync();

            await (await SendAsAsync(Student, HttpMethod.Get, GradesUrl)).ShouldBeProblemAsync(HttpStatusCode.Forbidden);
            await (await SendAsAsync(Student, HttpMethod.Get, $"{GradesUrl}/export.csv"))
                .ShouldBeProblemAsync(HttpStatusCode.Forbidden);
            await (await SendAsAsync(Teacher, HttpMethod.Get, $"{GradesUrl}/me"))
                .ShouldBeProblemAsync(HttpStatusCode.Forbidden);
        }

        [Theory]
        [InlineData("")]
        [InlineData("/me")]
        [InlineData("/export.csv")]
        public async Task Grades_WithoutAToken_ShouldBeUnauthorized(string path)
        {
            await GivenGroupAsync();

            await (await Client.GetAsync(GradesUrl + path)).ShouldBeProblemAsync(HttpStatusCode.Unauthorized);
        }

        private async Task<GradebookResponse> GetGradebookAsync()
        {
            return await ReadAsync<GradebookResponse>(await SendAsAsync(Teacher, HttpMethod.Get, GradesUrl));
        }

        private Task<CourseActivityResponse> CreateAssignmentAsync(
            string title,
            DateTimeOffset? dueAt = null,
            bool hidden = false)
        {
            return CreateActivityAsync(SectionId, new
            {
                kind = "assignment",
                title,
                body = "Treść",
                dueAt = dueAt ?? DateTimeOffset.UtcNow.AddDays(7),
                maxPoints = 10,
                lateAllowed = false,
                hidden
            });
        }

        private async Task GradeAsync(CourseActivityResponse assignment, User student, int points)
        {
            (await SendAsAsync(
                    Teacher,
                    HttpMethod.Put,
                    $"{CourseUrl}/activities/{assignment.Id}/submissions/{student.Id}/grade",
                    new { points, feedback = "Dobrze." }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
        }

        private static IEnumerable<string> Names(JsonElement element)
        {
            return element.EnumerateObject().Select(property => property.Name);
        }
    }
}
