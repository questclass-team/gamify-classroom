using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using QuestClass.Core.Common.Game;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Assignments
{
    /// <summary>The teacher's list of work, downloads and grades, and the points a grade sends to Game.</summary>
    public sealed class GradingEndpointTests : AssignmentTestBase
    {
        public GradingEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task List_ShouldShowEveryStudentByNameWithOrWithoutWork()
        {
            await GivenCourseSectionAsync();
            var anna = await AddUserAsync("anowak", firstName: "Anna", lastName: "Nowak");
            await AddGroupMemberAsync(Group, anna);
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm("Praca", [("praca.pdf", PdfBytes())]));

            var rows = await ListWorkAsync(activity.Id);

            rows.Select(row => (row.StudentName, row.StudentLogin, row.Status))
                .ShouldBe([("Anna Nowak", "anowak", "none"), ("Katarzyna Wójcik", "kwojcik", "submitted")]);
            rows[1].Text.ShouldBe("Praca");
            rows[1].Files.Single().Name.ShouldBe("praca.pdf");
            (rows[0].SubmittedAt, rows[0].Grade).ShouldBe((null, null));
        }

        [Fact]
        public async Task List_ShouldReturnTheShapeTheFrontendExpects()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm("Praca", [("praca.pdf", PdfBytes())]));
            await GradeAsync(activity.Id, 5);

            var response = await SendAsAsync(Teacher, HttpMethod.Get, $"{ActivityUrl(activity.Id)}/submissions");
            var row = (await response.Content.ReadFromJsonAsync<JsonElement>())[0];

            Names(row).ShouldBe([
                "studentId", "studentName", "studentLogin", "status", "submittedAt", "late", "text", "files", "grade"
            ]);
            Names(row.GetProperty("files")[0]).ShouldBe(["id", "name", "size", "contentType"]);
            Names(row.GetProperty("grade")).ShouldBe(["points", "feedback", "gradedAt", "gradedBy", "rewardedPoints"]);

            var own = await (await SendAsAsync(Student, HttpMethod.Get, MyWorkUrl(activity.Id))).Content
                .ReadFromJsonAsync<JsonElement>();
            Names(own).ShouldBe(["studentId", "status", "submittedAt", "late", "text", "files", "grade"]);
        }

        [Fact]
        public async Task DownloadSubmissionFile_ShouldSendTheStudentsFile()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            var pdf = PdfBytes("Praca studenta");
            var work = await SubmitAsync(activity.Id, WorkForm(files: [("praca.pdf", pdf)]));

            var download = await SendAsAsync(
                Teacher,
                HttpMethod.Get,
                $"{ActivityUrl(activity.Id)}/submissions/{Student.Id}/files/{work.Files[0].Id}");

            download.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await download.Content.ReadAsByteArrayAsync()).ShouldBe(pdf);
            download.Content.Headers.ContentDisposition!.DispositionType.ShouldBe("attachment");
        }

        [Fact]
        public async Task DownloadSubmissionFile_UnderAnotherStudentOrOutsider_ShouldReturn404()
        {
            await GivenCourseSectionAsync();
            var other = await AddUserAsync("pzielinski");
            await AddGroupMemberAsync(Group, other);
            var outsider = await AddUserAsync("anowak");
            var activity = await CreateAssignmentAsync();
            var work = await SubmitAsync(activity.Id, WorkForm(files: [("praca.pdf", PdfBytes())]));

            var underOther = await SendAsAsync(
                Teacher,
                HttpMethod.Get,
                $"{ActivityUrl(activity.Id)}/submissions/{other.Id}/files/{work.Files[0].Id}");
            var underOutsider = await SendAsAsync(
                Teacher,
                HttpMethod.Get,
                $"{ActivityUrl(activity.Id)}/submissions/{outsider.Id}/files/{work.Files[0].Id}");

            (await underOther.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Assignments.FileNotFound");
            (await underOutsider.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Assignments.StudentNotFound");
        }

        [Fact]
        public async Task Grade_ShouldSaveTheGradeAndShowItToTheStudent()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm("Praca"));

            var row = await GradeAsync(activity.Id, 9, "  Bardzo dobre kryteria.  ");

            (row.StudentId, row.StudentName, row.Status).ShouldBe((Student.Id, "Katarzyna Wójcik", "graded"));
            (row.Grade!.Points, row.Grade.Feedback, row.Grade.GradedBy).ShouldBe((9, "Bardzo dobre kryteria.", "Jan Kowalski"));
            var own = await GetMyWorkAsync(activity.Id);
            own.Status.ShouldBe("graded");
            own.Grade.ShouldBe(row.Grade);
            (await ListWorkAsync(activity.Id)).Single().Grade.ShouldBe(row.Grade);
        }

        [Fact]
        public async Task Grade_WithoutAHandIn_ShouldGradeTheMissingWork()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();

            var row = await GradeAsync(activity.Id, 0, "Brak pracy.");

            (row.Status, row.SubmittedAt, row.Late, row.Grade!.Points).ShouldBe(("graded", null, false, 0));
            (await SendAsAsync(Student, HttpMethod.Put, MyWorkUrl(activity.Id), WorkForm("Spóźniona")))
                .StatusCode.ShouldBe(HttpStatusCode.Conflict);
        }

        [Theory]
        [InlineData("{\"points\":11}", "Points")]
        [InlineData("{\"points\":-1}", "Points")]
        [InlineData("{\"points\":8.5}", "Points")]
        [InlineData("{\"feedback\":\"Brak punktów\"}", "Points")]
        public async Task Grade_WithInvalidPoints_ShouldReturn400(string json, string field)
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync(maxPoints: 10);

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Put,
                GradeUrl(activity.Id, Student.Id),
                new StringContent(json, System.Text.Encoding.UTF8, "application/json"));

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue(json);
            (await GetMyWorkAsync(activity.Id)).Status.ShouldBe("none");
        }

        [Fact]
        public async Task Grade_WithTooLongFeedback_ShouldReturn400()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Put,
                GradeUrl(activity.Id, Student.Id),
                new { points = 5, feedback = new string('x', 2001) });

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty("Feedback", out _).ShouldBeTrue();
        }

        [Fact]
        public async Task Grade_ForSomeoneOutsideTheGroup_ShouldReturn404()
        {
            await GivenCourseSectionAsync();
            var outsider = await AddUserAsync("anowak");
            var activity = await CreateAssignmentAsync();

            var response = await SendAsAsync(Teacher, HttpMethod.Put, GradeUrl(activity.Id, outsider.Id), new { points = 5 });

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Assignments.StudentNotFound");
        }

        [Fact]
        public async Task Grade_OnAPage_ShouldReturn404()
        {
            await GivenCourseSectionAsync();
            var page = await CreatePageAsync(SectionId, "Strona");

            var response = await SendAsAsync(Teacher, HttpMethod.Put, GradeUrl(page.Id, Student.Id), new { points = 5 });

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
        }

        [Fact]
        public async Task Grade_InAnArchivedGroup_ShouldReturn409ButTheListStillWorks()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            (await SendAsAsync(Teacher, HttpMethod.Post, $"/api/core/groups/{Group.Id}/archive")).StatusCode.ShouldBe(HttpStatusCode.OK);

            var response = await SendAsAsync(Teacher, HttpMethod.Put, GradeUrl(activity.Id, Student.Id), new { points = 5 });

            (await response.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Groups.Archived");
            (await ListWorkAsync(activity.Id)).Single().Status.ShouldBe("none");
        }

        [Fact]
        public async Task Grade_ShouldSendItsPointsToGameOnce()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync("Historyjki użytkownika");

            var first = await GradeAsync(activity.Id, 8);
            var again = await GradeAsync(activity.Id, 8, "Ten sam wynik.");

            Game.Recorded.ShouldBe([
                new GameReward(
                    Group.Id,
                    Student.Id,
                    8,
                    "Zadanie: Historyjki użytkownika",
                    $"assignment:{activity.Id}:{Student.Id}:8",
                    Teacher.Id.ToString())
            ]);
            (first.Grade!.RewardedPoints, again.Grade!.RewardedPoints).ShouldBe((8, 8));
        }

        [Fact]
        public async Task Regrade_ShouldSendOnlyARaiseAndTakeNothingBack()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync(maxPoints: 20);

            await GradeAsync(activity.Id, 10);
            var lowered = await GradeAsync(activity.Id, 6);
            var back = await GradeAsync(activity.Id, 10);
            var raised = await GradeAsync(activity.Id, 15);

            Game.Recorded.Select(reward => reward.Points).Order().ShouldBe([5, 10]);
            (lowered.Grade!.Points, lowered.Grade.RewardedPoints).ShouldBe((6, 10));
            back.Grade!.RewardedPoints.ShouldBe(10);
            raised.Grade!.RewardedPoints.ShouldBe(15);
        }

        [Fact]
        public async Task Grade_OfZero_ShouldSendNothing()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();

            var row = await GradeAsync(activity.Id, 0);

            Game.Recorded.ShouldBeEmpty();
            row.Grade!.RewardedPoints.ShouldBe(0);
        }

        [Fact]
        public async Task Grade_WhenGameIsDown_ShouldKeepTheGradeAndSendThePointsWithTheNextSave()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            Game.Available = false;

            var saved = await GradeAsync(activity.Id, 7);

            (saved.Grade!.Points, saved.Grade.RewardedPoints).ShouldBe((7, 0));
            Game.Recorded.ShouldBeEmpty();

            Game.Available = true;
            var resent = await GradeAsync(activity.Id, 7);

            resent.Grade!.RewardedPoints.ShouldBe(7);
            Game.Recorded.Single().Points.ShouldBe(7);
        }

        [Fact]
        public async Task Regrade_AfterGamesAnswerWasLost_ShouldNotCountThePointsTwice()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync("Raport", maxPoints: 20);
            Game.LosesAnswers = true;

            var saved = await GradeAsync(activity.Id, 8);

            saved.Grade!.RewardedPoints.ShouldBe(0);
            Game.Recorded.Single().Points.ShouldBe(8);

            // The repeated reward must be the same one, also after the assignment got another title.
            (await SendAsAsync(Teacher, HttpMethod.Patch, ActivityUrl(activity.Id), new { title = "Raport końcowy" }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
            Game.LosesAnswers = false;
            var raised = await GradeAsync(activity.Id, 10);

            raised.Grade!.RewardedPoints.ShouldBe(10);
            Game.Recorded.Select(reward => (reward.Points, reward.Reason)).Order().ShouldBe([
                (2, "Zadanie: Raport końcowy"),
                (8, "Zadanie: Raport")
            ]);
        }

        [Fact]
        public async Task Grade_AtTheSameMoment_ShouldNotGiveMoreThanTheHighestGrade()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync(maxPoints: 20);
            await GradeAsync(activity.Id, 1);

            var responses = await Task.WhenAll(Enumerable.Range(2, 8).Select(points =>
                SendAsAsync(Teacher, HttpMethod.Put, GradeUrl(activity.Id, Student.Id), new { points })));

            responses.ShouldAllBe(response =>
                response.StatusCode == HttpStatusCode.OK || response.StatusCode == HttpStatusCode.Conflict);

            var final = await GradeAsync(activity.Id, 12);

            final.Grade!.RewardedPoints.ShouldBe(12);
            Game.Recorded.Sum(reward => reward.Points).ShouldBe(12);
        }

        private static string[] Names(JsonElement element)
        {
            return element.EnumerateObject().Select(property => property.Name).ToArray();
        }
    }
}
