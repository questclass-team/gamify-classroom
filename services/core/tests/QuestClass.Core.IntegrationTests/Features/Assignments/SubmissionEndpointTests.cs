using System.Net;
using System.Text;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Assignments
{
    /// <summary>A student handing in, replacing, withdrawing and downloading their own work.</summary>
    public sealed class SubmissionEndpointTests : AssignmentTestBase
    {
        public SubmissionEndpointTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Get_BeforeTheFirstHandIn_ShouldReturnEmptyWork()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();

            var work = await GetMyWorkAsync(activity.Id);

            work.StudentId.ShouldBe(Student.Id);
            (work.Status, work.SubmittedAt, work.Late, work.Text, work.Grade).ShouldBe(("none", null, false, "", null));
            work.Files.ShouldBeEmpty();
        }

        [Fact]
        public async Task Submit_ShouldStoreTheAnswerAndTheFilesInTheirOrder()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            var pdf = PdfBytes("Historyjki");
            var csv = "id;historyjka\n1;Logowanie\n"u8.ToArray();

            var work = await SubmitAsync(
                activity.Id,
                WorkForm("  Odpowiedź w treści.  ", [("historyjki.pdf", pdf), ("backlog.csv", csv)]));

            (work.Status, work.Late, work.Text).ShouldBe(("submitted", false, "Odpowiedź w treści."));
            work.SubmittedAt.ShouldNotBeNull();
            work.Files.Select(file => (file.Name, file.Size, file.ContentType))
                .ShouldBe([("historyjki.pdf", pdf.Length, "application/pdf"), ("backlog.csv", csv.Length, "text/csv")]);
            (await GetMyWorkAsync(activity.Id)).ShouldBeEquivalentTo(work);
            StoredFileCount("submissions").ShouldBe(2);
        }

        [Fact]
        public async Task DownloadMyFile_ShouldSendTheFileAsAnAttachment()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            var pdf = PdfBytes("Moja praca");
            var work = await SubmitAsync(activity.Id, WorkForm(files: [("Praca – Wójcik.pdf", pdf)]));

            var download = await SendAsAsync(Student, HttpMethod.Get, $"{MyWorkUrl(activity.Id)}/files/{work.Files[0].Id}");

            download.StatusCode.ShouldBe(HttpStatusCode.OK);
            (await download.Content.ReadAsByteArrayAsync()).ShouldBe(pdf);
            download.Content.Headers.ContentType!.MediaType.ShouldBe("application/pdf");
            download.Content.Headers.ContentDisposition!.DispositionType.ShouldBe("attachment");
            download.Content.Headers.ContentDisposition.FileNameStar.ShouldBe("Praca – Wójcik.pdf");
            download.Headers.GetValues("X-Content-Type-Options").ShouldBe(["nosniff"]);
        }

        [Fact]
        public async Task DownloadMyFile_OfAnotherStudent_ShouldReturn404()
        {
            await GivenCourseSectionAsync();
            var other = await AddUserAsync("pzielinski");
            await AddGroupMemberAsync(Group, other);
            var activity = await CreateAssignmentAsync();
            var theirs = await SubmitAsync(activity.Id, WorkForm(files: [("praca.pdf", PdfBytes())]), other);

            var response = await SendAsAsync(Student, HttpMethod.Get, $"{MyWorkUrl(activity.Id)}/files/{theirs.Files[0].Id}");

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Assignments.FileNotFound");
        }

        [Fact]
        public async Task Submit_AgainWithKeptFiles_ShouldReplaceTheHandInAndDeleteTheDroppedFiles()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            var first = await SubmitAsync(activity.Id, WorkForm("Pierwsza", [("a.pdf", PdfBytes("A")), ("b.pdf", PdfBytes("B"))]));
            var keep = first.Files.Single(file => file.Name == "b.pdf");

            var second = await SubmitAsync(activity.Id, WorkForm("Druga", [("c.txt", "Notatki"u8.ToArray())], [keep.Id]));

            second.Text.ShouldBe("Druga");
            second.Files.Select(file => file.Name).ShouldBe(["b.pdf", "c.txt"]);
            second.Files[0].ShouldBe(keep);
            second.SubmittedAt.ShouldNotBeNull();
            second.SubmittedAt.Value.ShouldBeGreaterThanOrEqualTo(first.SubmittedAt!.Value);
            StoredFileCount("submissions").ShouldBe(2);
        }

        [Theory]
        [InlineData("empty", "Submission")]
        [InlineData("blank text only", "Submission")]
        [InlineData("text too long", "Text")]
        [InlineData("six files", "Files")]
        [InlineData("program", "Files")]
        [InlineData("html named pdf", "Files")]
        [InlineData("unknown file to keep", "Files")]
        [InlineData("not an id to keep", "Files")]
        public async Task Submit_WithInvalidWork_ShouldReturnTheErrorUnderTheFieldAndStoreNothing(string @case, string field)
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            var form = @case switch
            {
                "empty" => WorkForm(""),
                "blank text only" => WorkForm("   "),
                "text too long" => WorkForm(new string('x', 20_001)),
                "six files" => WorkForm(files: Enumerable.Range(1, 6).Select(index => ($"{index}.pdf", PdfBytes()))),
                "program" => WorkForm(files: [("setup.exe", "MZ"u8.ToArray())]),
                "html named pdf" => WorkForm(files: [("praca.pdf", "<html><script>alert(1)</script>"u8.ToArray())]),
                "unknown file to keep" => WorkForm("Tekst", keep: [Guid.NewGuid()]),
                _ => Keep(WorkForm("Tekst"), "nie-id")
            };

            var response = await SendAsAsync(Student, HttpMethod.Put, MyWorkUrl(activity.Id), form);

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue(@case);
            StoredFileCount("submissions").ShouldBe(0);
            (await GetMyWorkAsync(activity.Id)).Status.ShouldBe("none");
        }

        [Fact]
        public async Task Submit_WithAFileOfAnotherType_ShouldNameTheFileInTheError()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();

            var response = await SendAsAsync(Student, HttpMethod.Put, MyWorkUrl(activity.Id), WorkForm(files: [("wirus.exe", "MZ"u8.ToArray())]));

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").GetProperty("Files")[0].GetString()!.ShouldStartWith("wirus.exe: ");
        }

        [Fact]
        public async Task Submit_AfterTheDeadline_ShouldReturn409UnlessLateWorkIsTaken()
        {
            await GivenCourseSectionAsync();
            var closed = await CreateAssignmentAsync("Zamknięte", dueAt: LastWeek);
            var lateAllowed = await CreateAssignmentAsync("Po terminie", dueAt: LastWeek, lateAllowed: true);

            var refused = await SendAsAsync(Student, HttpMethod.Put, MyWorkUrl(closed.Id), WorkForm("Spóźniona"));
            var late = await SubmitAsync(lateAllowed.Id, WorkForm("Spóźniona"));

            (await refused.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Assignments.Closed");
            (late.Status, late.Late).ShouldBe(("late", true));
            (await ActivityInCourseAsync(Student, lateAllowed.Id)).MyResult!.Status.ShouldBe("late");
        }

        [Fact]
        public async Task MovingTheDeadline_ShouldChangeWhetherTheWorkIsLate()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync(dueAt: LastWeek, lateAllowed: true);
            (await SubmitAsync(activity.Id, WorkForm("Praca"))).Status.ShouldBe("late");

            (await SendAsAsync(Teacher, HttpMethod.Patch, ActivityUrl(activity.Id), new { dueAt = NextWeek }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);

            var work = await GetMyWorkAsync(activity.Id);
            (work.Status, work.Late).ShouldBe(("submitted", false));
        }

        [Fact]
        public async Task GradedWork_ShouldNotChange()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm("Praca"));
            await GradeAsync(activity.Id, 9);

            var replace = await SendAsAsync(Student, HttpMethod.Put, MyWorkUrl(activity.Id), WorkForm("Poprawka"));
            var withdraw = await SendAsAsync(Student, HttpMethod.Delete, MyWorkUrl(activity.Id));

            (await replace.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Assignments.Graded");
            (await withdraw.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Assignments.Graded");
            (await GetMyWorkAsync(activity.Id)).Text.ShouldBe("Praca");
        }

        [Fact]
        public async Task Withdraw_ShouldDeleteTheHandInWithItsFiles()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm("Praca", [("praca.pdf", PdfBytes())]));

            var response = await SendAsAsync(Student, HttpMethod.Delete, MyWorkUrl(activity.Id));

            response.StatusCode.ShouldBe(HttpStatusCode.NoContent);
            (await GetMyWorkAsync(activity.Id)).Status.ShouldBe("none");
            StoredFileCount("submissions").ShouldBe(0);
        }

        [Fact]
        public async Task Withdraw_WithNothingHandedIn_ShouldReturn404()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();

            var response = await SendAsAsync(Student, HttpMethod.Delete, MyWorkUrl(activity.Id));

            (await response.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Assignments.SubmissionNotFound");
        }

        [Fact]
        public async Task Withdraw_AfterTheDeadlineWithoutLateWork_ShouldReturn409()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm("Praca"));
            (await SendAsAsync(Teacher, HttpMethod.Patch, ActivityUrl(activity.Id), new { dueAt = LastWeek }))
                .StatusCode.ShouldBe(HttpStatusCode.OK);

            var response = await SendAsAsync(Student, HttpMethod.Delete, MyWorkUrl(activity.Id));

            (await response.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Assignments.Closed");
        }

        [Fact]
        public async Task HiddenAssignmentAndOtherKinds_ShouldNotBeFoundForTheStudent()
        {
            await GivenCourseSectionAsync();
            var hidden = await CreateAssignmentAsync(hidden: true);
            var page = await CreatePageAsync(SectionId, "Strona");

            foreach (var id in new[] { hidden.Id, page.Id, Guid.NewGuid() })
            {
                var get = await SendAsAsync(Student, HttpMethod.Get, MyWorkUrl(id));
                var put = await SendAsAsync(Student, HttpMethod.Put, MyWorkUrl(id), WorkForm("Praca"));

                (await get.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
                (await put.ShouldBeProblemAsync(HttpStatusCode.NotFound)).Title().ShouldBe("Courses.ActivityNotFound");
            }
        }

        [Fact]
        public async Task ArchivedGroup_ShouldStillShowTheWorkButRefuseChanges()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm("Praca"));
            (await SendAsAsync(Teacher, HttpMethod.Post, $"/api/core/groups/{Group.Id}/archive")).StatusCode.ShouldBe(HttpStatusCode.OK);

            var replace = await SendAsAsync(Student, HttpMethod.Put, MyWorkUrl(activity.Id), WorkForm("Poprawka"));
            var withdraw = await SendAsAsync(Student, HttpMethod.Delete, MyWorkUrl(activity.Id));

            (await replace.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Groups.Archived");
            (await withdraw.ShouldBeProblemAsync(HttpStatusCode.Conflict)).Title().ShouldBe("Groups.Archived");
            (await GetMyWorkAsync(activity.Id)).Text.ShouldBe("Praca");
        }

        private static MultipartFormDataContent Keep(MultipartFormDataContent form, string id)
        {
            form.Add(new StringContent(id, Encoding.UTF8), "keepFileIds");
            return form;
        }
    }
}
