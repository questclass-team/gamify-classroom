using System.Net;
using System.Net.Http.Json;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.IntegrationTests.Infrastructure;
using Shouldly;

namespace QuestClass.Core.IntegrationTests.Features.Assignments
{
    /// <summary>The assignment as a course activity: its own fields and the per-caller fields in the course.</summary>
    public sealed class AssignmentActivityTests : AssignmentTestBase
    {
        public AssignmentActivityTests(IntegrationTestFixture fixture)
            : base(fixture)
        {
        }

        [Fact]
        public async Task Create_ShouldStoreTheAssignmentFieldsAndCountTheGroupsWork()
        {
            await GivenCourseSectionAsync();
            var dueAt = new DateTimeOffset(2026, 12, 18, 22, 59, 0, TimeSpan.Zero);

            var activity = await CreateActivityAsync(
                SectionId,
                new { kind = "assignment", title = " Raport ", body = " Polecenie. ", dueAt, maxPoints = 20 });

            activity.Kind.ShouldBe("assignment");
            (activity.Title, activity.Body).ShouldBe(("Raport", "Polecenie."));
            (activity.DueAt, activity.MaxPoints, activity.LateAllowed).ShouldBe((dueAt, 20, false));
            (activity.Url, activity.StartsAt, activity.Place, activity.File).ShouldBe((null, null, null, null));
            activity.SubmissionCounts.ShouldBe(new SubmissionCountsResponse(Students: 1, Submitted: 0, Graded: 0));
            activity.MyResult.ShouldBeNull();
        }

        [Fact]
        public async Task OtherKinds_ShouldHaveNoAssignmentFields()
        {
            await GivenCourseSectionAsync();

            var page = await CreateActivityAsync(SectionId, new { kind = "page", title = "Strona", dueAt = NextWeek, maxPoints = 5 });

            (page.DueAt, page.MaxPoints, page.LateAllowed, page.MyResult, page.SubmissionCounts)
                .ShouldBe((null, null, null, null, null));
        }

        [Theory]
        [InlineData("no deadline", "DueAt")]
        [InlineData("no points", "MaxPoints")]
        [InlineData("zero points", "MaxPoints")]
        [InlineData("too many points", "MaxPoints")]
        [InlineData("half a point", "MaxPoints")]
        public async Task Create_WithInvalidAssignmentFields_ShouldReturnTheErrorUnderTheField(string @case, string field)
        {
            await GivenCourseSectionAsync();
            object body = @case switch
            {
                "no deadline" => new { kind = "assignment", title = "Zadanie", maxPoints = 10 },
                "no points" => new { kind = "assignment", title = "Zadanie", dueAt = NextWeek },
                "zero points" => new { kind = "assignment", title = "Zadanie", dueAt = NextWeek, maxPoints = 0 },
                "too many points" => new { kind = "assignment", title = "Zadanie", dueAt = NextWeek, maxPoints = 1001 },
                _ => new { kind = "assignment", title = "Zadanie", dueAt = NextWeek, maxPoints = 8.5 }
            };

            var response = await SendAsAsync(Teacher, HttpMethod.Post, $"{CourseUrl}/sections/{SectionId}/activities", body);

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue(@case);
        }

        [Fact]
        public async Task Update_ShouldChangeTheAssignmentFields()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            var dueAt = new DateTimeOffset(2027, 1, 15, 12, 0, 0, TimeSpan.Zero);

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Patch,
                ActivityUrl(activity.Id),
                new { body = "Nowe polecenie", dueAt, maxPoints = 30, lateAllowed = true });

            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            var updated = (await response.Content.ReadFromJsonAsync<CourseActivityResponse>())!;
            (updated.Body, updated.DueAt, updated.MaxPoints, updated.LateAllowed).ShouldBe(("Nowe polecenie", dueAt, 30, true));
            updated.SubmissionCounts.ShouldNotBeNull();
        }

        [Fact]
        public async Task DueAt_WithAZoneOffset_ShouldBeStoredAsTheSameMomentInUtc()
        {
            await GivenCourseSectionAsync();
            var created = new DateTimeOffset(2026, 12, 20, 23, 59, 0, TimeSpan.FromHours(1));
            var changed = new DateTimeOffset(2027, 1, 15, 8, 30, 0, TimeSpan.FromHours(-5));

            var activity = await CreateActivityAsync(
                SectionId,
                new { kind = "assignment", title = "Raport", dueAt = created, maxPoints = 20 });
            var response = await SendAsAsync(Teacher, HttpMethod.Patch, ActivityUrl(activity.Id), new { dueAt = changed });

            ShouldBeUtc(activity.DueAt, created);
            response.StatusCode.ShouldBe(HttpStatusCode.OK);
            ShouldBeUtc((await response.Content.ReadFromJsonAsync<CourseActivityResponse>())!.DueAt, changed);
            ShouldBeUtc((await GetCourseAsync(Teacher)).Sections[0].Activities.ShouldHaveSingleItem().DueAt, changed);
        }

        [Theory]
        [InlineData("{\"dueAt\":null}", "DueAt")]
        [InlineData("{\"maxPoints\":null}", "MaxPoints")]
        [InlineData("{\"maxPoints\":2.5}", "MaxPoints")]
        [InlineData("{\"lateAllowed\":null}", "LateAllowed")]
        public async Task Update_RemovingARequiredField_ShouldReturn400(string json, string field)
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();

            var response = await SendAsAsync(
                Teacher,
                HttpMethod.Patch,
                ActivityUrl(activity.Id),
                new StringContent(json, System.Text.Encoding.UTF8, "application/json"));

            var problem = await response.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").TryGetProperty(field, out _).ShouldBeTrue(json);
        }

        [Fact]
        public async Task Update_MaxPointsBelowAGivenGrade_ShouldReturn400()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync(maxPoints: 10);
            await GradeAsync(activity.Id, 8);

            var lower = await SendAsAsync(Teacher, HttpMethod.Patch, ActivityUrl(activity.Id), new { maxPoints = 7 });
            var equal = await SendAsAsync(Teacher, HttpMethod.Patch, ActivityUrl(activity.Id), new { maxPoints = 8 });

            var problem = await lower.ShouldBeProblemAsync(HttpStatusCode.BadRequest);
            problem.GetProperty("errors").GetProperty("MaxPoints")[0].GetString()!.ShouldContain("8");
            equal.StatusCode.ShouldBe(HttpStatusCode.OK);
        }

        [Fact]
        public async Task Course_ShouldGiveTheStudentTheirOwnResultAndTheTeacherTheCounts()
        {
            await GivenCourseSectionAsync();
            var other = await AddUserAsync("pzielinski", firstName: "Piotr", lastName: "Zieliński");
            await AddGroupMemberAsync(Group, other);
            var activity = await CreateAssignmentAsync();

            (await ActivityInCourseAsync(Student, activity.Id)).MyResult.ShouldBe(new ActivityResultResponse("none", null, null));

            await SubmitAsync(activity.Id, WorkForm("Odpowiedź"));
            (await ActivityInCourseAsync(Student, activity.Id)).MyResult!.Status.ShouldBe("submitted");

            var graded = await GradeAsync(activity.Id, 7, student: other);
            var studentView = await ActivityInCourseAsync(other, activity.Id);
            var teacherView = await ActivityInCourseAsync(Teacher, activity.Id);

            studentView.MyResult.ShouldBe(new ActivityResultResponse("graded", 7, graded.Grade!.GradedAt));
            studentView.SubmissionCounts.ShouldBeNull();
            teacherView.SubmissionCounts.ShouldBe(new SubmissionCountsResponse(Students: 2, Submitted: 1, Graded: 1));
            teacherView.MyResult.ShouldBeNull();
        }

        [Fact]
        public async Task Course_ShouldCountOnlyTheCurrentStudents()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm("Odpowiedź"));

            (await SendAsAsync(Teacher, HttpMethod.Delete, $"/api/core/groups/{Group.Id}/students/{Student.Id}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            (await ActivityInCourseAsync(Teacher, activity.Id)).SubmissionCounts
                .ShouldBe(new SubmissionCountsResponse(Students: 0, Submitted: 0, Graded: 0));
        }

        [Fact]
        public async Task Delete_ShouldDeleteTheHandInsWithTheirFiles()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm(files: [("praca.pdf", PdfBytes())]));
            StoredFileCount("submissions").ShouldBe(1);

            (await SendAsAsync(Teacher, HttpMethod.Delete, ActivityUrl(activity.Id))).StatusCode.ShouldBe(HttpStatusCode.NoContent);

            StoredFileCount("submissions").ShouldBe(0);
        }

        [Fact]
        public async Task DeleteSection_ShouldDeleteTheHandInsOfItsAssignments()
        {
            await GivenCourseSectionAsync();
            var activity = await CreateAssignmentAsync();
            await SubmitAsync(activity.Id, WorkForm(files: [("praca.pdf", PdfBytes())]));

            (await SendAsAsync(Teacher, HttpMethod.Delete, $"{CourseUrl}/sections/{SectionId}"))
                .StatusCode.ShouldBe(HttpStatusCode.NoContent);

            StoredFileCount("submissions").ShouldBe(0);
        }
    }
}
